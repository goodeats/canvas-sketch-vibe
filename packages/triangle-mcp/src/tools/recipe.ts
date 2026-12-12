import { assertReleasedEngine, ENGINE_VERSION, validateRecipe } from '@canvas-sketch-vibe/triangle-core';
import { listPresets } from '@canvas-sketch-vibe/triangle-core/presets';
import { z } from 'zod';
import {
  generationRecipeInput,
  listCursor,
  MCP_LIST_DEFAULT_LIMIT,
  MCP_LIST_MAX_LIMIT,
  type RegisterTools,
  result,
  storedName,
  withRecipeErrors
} from '../server-helpers.js';

export const registerListPresets: RegisterTools = (server) => {
  server.registerTool(
    'list_presets',
    {
      title: 'List preset recipes',
      description:
        'Starting-point recipes to copy and modify. Returns each preset name, description, and full recipe JSON. How-it-works docs (presets, recipes, Lab, guides) are MCP resources at triangle://docs/<slug>; resources/list lists them, starting with triangle://docs/index.',
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: z.object({
        presets: z.array(
          z.object({ name: z.string(), description: z.string().nullable(), recipe: z.unknown() })
        )
      })
    },
    () => result({ presets: listPresets() })
  );
};

export const registerValidateRecipe: RegisterTools = (server) => {
  server.registerTool(
    'validate_recipe',
    {
      title: 'Validate a recipe',
      description:
        'Check a recipe against the schema and the current engine item budget without rendering. Errors name the exact path to fix (e.g. layers[0].designs.fill.color). Warnings flag footguns that still render, such as a contain-fit image that letterboxes under placement. Field reference and engine gates: read the triangle://docs/recipes resource.',
      inputSchema: z.object({ recipe: z.unknown().describe('Recipe JSON to check') }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: z.object({
        ok: z.literal(true),
        schemaVersion: z.number(),
        name: z.string().nullable(),
        warnings: z.array(
          z.object({
            path: z.array(z.union([z.string(), z.number()])),
            message: z.string()
          })
        )
      })
    },
    withRecipeErrors(({ recipe }) => {
      const { recipe: parsed, warnings } = validateRecipe(recipe);
      return result({
        ok: true as const,
        schemaVersion: parsed.schemaVersion,
        name: parsed.name ?? null,
        warnings
      });
    })
  );
};

export const registerSaveRecipe: RegisterTools = (server, ctx) => {
  const { db, resolveBase } = ctx;
  server.registerTool(
    'save_recipe',
    {
      title: 'Save a recipe',
      description:
        'Save a recipe as a new revision under its name, pinned to this engine. Recipe JSON does not contain engineVersion; the pin is store metadata (export then save elsewhere pins that host current engine). A hosted base.rollId is resolved to its stored scene before saving. Saving identical JSON is a no-op (created=false, pin unchanged). Revisions are never overwritten.',
      inputSchema: z.object({
        recipe: generationRecipeInput,
        name: z.string().min(1).optional().describe('Stored name; defaults to the recipe "name" field')
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      },
      outputSchema: z.object({
        name: z.string(),
        recipeId: z.string(),
        revision: z.number(),
        engineVersion: z.string(),
        created: z.boolean()
      })
    },
    withRecipeErrors(({ recipe, name }) => {
      const { revision, created } = db().saveRecipe(resolveBase(recipe), { name });
      return result({
        name: revision.name,
        recipeId: revision.recipeId,
        revision: revision.revision,
        engineVersion: revision.engineVersion,
        created
      });
    })
  );
};

export const registerListRecipes: RegisterTools = (server, ctx) => {
  const { db } = ctx;
  server.registerTool(
    'list_recipes',
    {
      title: 'List stored recipes',
      description: [
        'Stored recipes, most recently updated first, with their latest revision number.',
        `Paged: pass "limit" (1–${MCP_LIST_MAX_LIMIT}) and the previous response's opaque "nextCursor" as "cursor" until nextCursor is null. An invalid or tampered cursor returns isError.`
      ].join(' '),
      inputSchema: z.object({
        cursor: listCursor.optional(),
        limit: z.number().int().min(1).max(MCP_LIST_MAX_LIMIT).default(MCP_LIST_DEFAULT_LIMIT)
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: z.object({
        recipes: z.array(
          z.object({ id: z.string(), name: z.string(), revision: z.number(), updatedAt: z.string() })
        ),
        nextCursor: z.string().nullable()
      })
    },
    ({ cursor, limit }) => result(db().listRecipePage({ cursor, limit }))
  );
};

export const registerGetRecipe: RegisterTools = (server, ctx) => {
  const { db } = ctx;
  server.registerTool(
    'get_recipe',
    {
      title: 'Get a stored recipe',
      description:
        'Return a stored recipe revision exactly as saved (latest unless "revision" is given), including its pinned engineVersion.',
      inputSchema: z.object({ name: storedName, revision: z.number().int().min(1).optional() }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: z.object({
        name: z.string(),
        revision: z.number(),
        engineVersion: z.string(),
        recipe: z.unknown()
      })
    },
    withRecipeErrors(({ name, revision }) => {
      const stored = db().getRevision(name, revision);
      return result({
        name: stored.name,
        revision: stored.revision,
        engineVersion: stored.engineVersion,
        recipe: stored.json
      });
    })
  );
};

export const registerUpgradeRecipe: RegisterTools = (server, ctx) => {
  const { db } = ctx;
  server.registerTool(
    'upgrade_recipe',
    {
      title: 'Upgrade a recipe revision to another engine',
      description:
        'Copy a stored recipe revision onto a new revision pinned to a retained engine (default: this engine). The original revision is unchanged. Calling again with the same source JSON and target pin returns the existing copy (created=false). Does not create rolls. schemaVersion is not changed. Recipe JSON stays portable and does not gain engineVersion.',
      inputSchema: z.object({
        name: storedName,
        revision: z.number().int().min(1).optional(),
        engineVersion: z.string().min(1).default(ENGINE_VERSION).describe('Target retained engine SemVer')
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false
      },
      outputSchema: z.object({
        name: z.string(),
        originalRevision: z.number(),
        originalEngineVersion: z.string(),
        revision: z.number(),
        engineVersion: z.string(),
        created: z.boolean()
      })
    },
    withRecipeErrors(({ name, revision, engineVersion }) => {
      assertReleasedEngine(engineVersion);
      const upgraded = db().upgradeRevision(name, { revision, engineVersion });
      return result({
        name: upgraded.revision.name,
        originalRevision: upgraded.original.revision,
        originalEngineVersion: upgraded.original.engineVersion,
        revision: upgraded.revision.revision,
        engineVersion: upgraded.revision.engineVersion,
        created: upgraded.created
      });
    })
  );
};
