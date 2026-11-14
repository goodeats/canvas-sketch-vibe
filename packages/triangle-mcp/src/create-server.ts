import {
  assertItemBudget,
  assertReleasedEngine,
  CURRENT_SCHEMA_VERSION,
  ENGINE_VERSION,
  generate,
  generatePinned,
  MCP_RERENDER_RECOVERY_HINT,
  newSeed,
  parseRecipe,
  RecipeError,
  recipeV1,
  renderSvg
} from '@canvas-sketch-vibe/triangle-core';
import { renderPng } from '@canvas-sketch-vibe/triangle-core/png';
import { listPresets } from '@canvas-sketch-vibe/triangle-core/presets';
import { openStore, type RecipeStore } from '@canvas-sketch-vibe/triangle-core/store';
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { untitledRecipeName } from './untitled-recipe-name.js';

export const SERVER_NAME = 'triangle';

type ImageBlock = { type: 'image'; data: string; mimeType: 'image/png' };
const image = (png: Buffer): ImageBlock => ({
  type: 'image',
  data: png.toString('base64'),
  mimeType: 'image/png'
});

function result<T extends object>(structured: T, images: ImageBlock[] = []) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(structured) }, ...images],
    structuredContent: structured
  };
}

function withRecipeErrors<A, R>(handler: (args: A) => R): (args: A) => R {
  return (args) => {
    try {
      return handler(args);
    } catch (error) {
      if (error instanceof RecipeError) throw new Error(`invalid recipe:\n${error.message}`);
      throw error;
    }
  };
}

// Advertise the full recipe JSON Schema to the model but pass the JSON through untouched: parseRecipe
// validates it (any supported schemaVersion, readable errors) and the store saves it exactly as given.
const { $schema: _, ...recipeJsonSchema } = z.toJSONSchema(recipeV1, { io: 'input' });
const recipeInput = z.unknown().meta({
  ...recipeJsonSchema,
  description: `Triangle recipe JSON (schemaVersion ${CURRENT_SCHEMA_VERSION}). Start from list_presets. Every roll re-randomizes positions, sizes, colors, rotations, and (when line.width is {min, max}) stroke widths within the ranges the recipe allows. line.width is a fixed number or {min, max} (engine 1.6.0; older pins accept only a number). Fill and stroke basis "range" (engine 1.7.0) samples each triangle on the OKLCH segment from \`from\` to \`to\` using seed:layerN:fill or seed:layerN:stroke; older pins reject it. Fill basis "match-stroke" copies that sampled stroke when the hex is in colors; a range stroke is copied for every triangle (engine 2.0.0). designs.placement (engine 2.1.0) skips or retries a triangle whose centre matches a pixel condition on designs.image (color ΔE, a channel range, or alpha). skip drops it. retry draws a new position in the layer frame from seed:layerN:placement, up to maxAttempts (default 4). Older pins reject placement. Presets: placement-skip-quadrant, placement-retry-subject.`
});
const storedName = z.string().min(1).describe('Name (or id) of a stored recipe; see list_recipes');
const previewWidth = z
  .number()
  .int()
  .min(64)
  .max(4096)
  .describe('PNG width in pixels (height keeps the canvas aspect ratio)');

const rollRow = z.object({
  id: z.string(),
  recipe: z.string(),
  revision: z.number(),
  seed: z.string(),
  engineVersion: z.string(),
  itemCount: z.number(),
  starred: z.boolean(),
  pngWidth: z.number(),
  createdAt: z.string(),
  parentRollId: z.string().nullable()
});

export interface CreateServerOptions {
  /** SQLite file; defaults to $ART_DB_PATH or data/art.sqlite. Opened on first use. */
  dbPath?: string;
}

/** One server instance per connection; the store is opened lazily and closed with the server. */
export function createServer(options: CreateServerOptions = {}): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: ENGINE_VERSION });

  let store: RecipeStore | undefined;
  const db = () => {
    store ??= openStore(options.dbPath);
    return store;
  };
  server.server.onclose = () => store?.close();

  const inlineStoreName = (recipe: unknown): string => {
    const parsed = parseRecipe(recipe);
    return parsed.name ?? untitledRecipeName(parsed);
  };

  /** Inline recipes are written unless the caller passes save=false. Unnamed ones get a stable store name. */
  const resolveRecipe = (input: { recipe?: unknown; name?: string; save: boolean }) => {
    if ((input.recipe === undefined) === (input.name === undefined)) {
      throw new Error('pass exactly one of "recipe" (inline JSON) or "name" (a stored recipe)');
    }
    if (input.name !== undefined || input.save) {
      const stored =
        input.name !== undefined
          ? db().getRevision(input.name)
          : db().saveRecipe(input.recipe, { name: inlineStoreName(input.recipe) }).revision;
      return { recipe: stored.recipe, stored, engineVersion: stored.engineVersion };
    }
    return { recipe: parseRecipe(input.recipe), stored: undefined, engineVersion: ENGINE_VERSION };
  };

  server.registerTool(
    'list_presets',
    {
      title: 'List preset recipes',
      description:
        'Starting-point recipes to copy and modify. Returns each preset name, description, and full recipe JSON.',
      annotations: { readOnlyHint: true, idempotentHint: true },
      outputSchema: z.object({
        presets: z.array(
          z.object({ name: z.string(), description: z.string().nullable(), recipe: z.unknown() })
        )
      })
    },
    () => result({ presets: listPresets() })
  );

  server.registerTool(
    'validate_recipe',
    {
      title: 'Validate a recipe',
      description:
        'Check a recipe against the schema and the current engine item budget without rendering. Errors name the exact path to fix (e.g. layers[0].designs.fill.color).',
      inputSchema: z.object({ recipe: z.unknown().describe('Recipe JSON to check') }),
      annotations: { readOnlyHint: true, idempotentHint: true },
      outputSchema: z.object({ ok: z.literal(true), schemaVersion: z.number(), name: z.string().nullable() })
    },
    withRecipeErrors(({ recipe }) => {
      const parsed = parseRecipe(recipe);
      assertItemBudget(parsed);
      return result({ ok: true as const, schemaVersion: parsed.schemaVersion, name: parsed.name ?? null });
    })
  );

  server.registerTool(
    'roll',
    {
      title: 'Roll a recipe',
      description: [
        'Generate and render rolls of a recipe and return each as a PNG you can look at.',
        'Pass an inline "recipe" or the "name" of a stored one. Each roll gets a fresh random seed unless "seed" is given (same recipe + seed + pinned engineVersion = same image). Stored recipes generate with that revision\'s pinned engine; inline recipes use this engine.',
        'Each roll is saved so it shows up in the hosted /rolls feed. An inline recipe with no "name" is stored as untitled-<hash> of its parsed JSON (same recipe, same name). Pass save=false for a throwaway preview that is not stored. "width" only sizes the preview; stored PNGs stay at full canvas size. Pass parentRollId to store the roll as a child in that roll\'s thread. parentRollId is only kept when save is true.'
      ].join(' '),
      inputSchema: z.object({
        recipe: recipeInput.optional(),
        name: storedName.optional(),
        seed: z.string().min(1).optional().describe('Reproduce one specific roll'),
        count: z.number().int().min(1).max(8).default(1).describe('Number of rolls with fresh seeds'),
        width: previewWidth.default(512),
        save: z
          .boolean()
          .default(true)
          .describe(
            'Store the recipe revision and the rolls. Defaults to true. An inline recipe with no name is stored as untitled-<hash>. Pass false for a preview that is not stored.'
          ),
        parentRollId: z
          .string()
          .min(1)
          .optional()
          .describe(
            'Store this roll as a child of an existing roll. Requires save=true (the default). The parent roll is not changed.'
          )
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      outputSchema: z.object({
        rolls: z.array(
          z.object({
            seed: z.string(),
            items: z.number(),
            engineVersion: z.string(),
            parentRollId: z.string().nullable(),
            rollId: z.string().optional(),
            recipe: z.string().optional(),
            revision: z.number().optional()
          })
        )
      })
    },
    withRecipeErrors((args) => {
      if (args.seed !== undefined && args.count > 1)
        throw new Error('"seed" reproduces one roll; drop "count" or "seed"');
      if (args.parentRollId !== undefined && !args.save) {
        throw new Error(
          'parentRollId only applies to a stored roll. Drop parentRollId, or leave save at its default (true) so the child is kept.'
        );
      }
      const { recipe, stored: revision, engineVersion } = resolveRecipe(args);
      const stored = args.save ? revision : undefined;

      const rolls = [];
      const images = [];
      for (let index = 0; index < args.count; index += 1) {
        const seed = args.seed ?? newSeed();
        const scene = generate(recipe, seed, engineVersion);
        const svg = renderSvg(scene);
        const png = renderPng(svg, { width: args.width });
        images.push(image(png));
        const savedRoll = stored
          ? db().addRoll({
              revisionId: stored.revisionId,
              seed,
              engineVersion: scene.engineVersion,
              itemCount: scene.items.length,
              png: args.width === recipe.canvas.width ? png : renderPng(svg),
              pngWidth: recipe.canvas.width,
              parentRollId: args.parentRollId
            })
          : undefined;
        const saved = savedRoll
          ? {
              rollId: savedRoll.id,
              recipe: stored?.name,
              revision: stored?.revision,
              parentRollId: savedRoll.parentRollId
            }
          : { parentRollId: null };
        rolls.push({ seed, items: scene.items.length, engineVersion: scene.engineVersion, ...saved });
      }
      return result({ rolls }, images);
    })
  );

  server.registerTool(
    'save_recipe',
    {
      title: 'Save a recipe',
      description:
        'Save a recipe as a new revision under its name, pinned to this engine. Recipe JSON does not contain engineVersion; the pin is store metadata (export then save elsewhere pins that host current engine). Saving identical JSON is a no-op (created=false, pin unchanged). Revisions are never overwritten.',
      inputSchema: z.object({
        recipe: recipeInput,
        name: z.string().min(1).optional().describe('Stored name; defaults to the recipe "name" field')
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
      outputSchema: z.object({
        name: z.string(),
        recipeId: z.string(),
        revision: z.number(),
        engineVersion: z.string(),
        created: z.boolean()
      })
    },
    withRecipeErrors(({ recipe, name }) => {
      const { revision, created } = db().saveRecipe(recipe, { name });
      return result({
        name: revision.name,
        recipeId: revision.recipeId,
        revision: revision.revision,
        engineVersion: revision.engineVersion,
        created
      });
    })
  );

  server.registerTool(
    'list_recipes',
    {
      title: 'List stored recipes',
      description: 'Stored recipes, most recently updated first, with their latest revision number.',
      annotations: { readOnlyHint: true, idempotentHint: true },
      outputSchema: z.object({
        recipes: z.array(
          z.object({ id: z.string(), name: z.string(), revision: z.number(), updatedAt: z.string() })
        )
      })
    },
    () => result({ recipes: db().listRecipes() })
  );

  server.registerTool(
    'get_recipe',
    {
      title: 'Get a stored recipe',
      description:
        'Return a stored recipe revision exactly as saved (latest unless "revision" is given), including its pinned engineVersion.',
      inputSchema: z.object({ name: storedName, revision: z.number().int().min(1).optional() }),
      annotations: { readOnlyHint: true, idempotentHint: true },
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

  server.registerTool(
    'list_rolls',
    {
      title: 'List stored rolls',
      description:
        'Stored rolls, newest first, including children. parentRollId is null when the roll starts a thread. Filter by recipe and/or starred.',
      inputSchema: z.object({
        name: storedName.optional(),
        starred: z.boolean().optional(),
        limit: z.number().int().min(1).max(200).default(20)
      }),
      annotations: { readOnlyHint: true, idempotentHint: true },
      outputSchema: z.object({ rolls: z.array(rollRow) })
    },
    ({ name, starred, limit }) => result({ rolls: db().listRolls({ recipe: name, starred, limit }) })
  );

  server.registerTool(
    'star_roll',
    {
      title: 'Star or unstar a roll',
      description: 'Mark a stored roll as a keeper (starred=true) or remove the mark.',
      inputSchema: z.object({ rollId: z.string().min(1), starred: z.boolean().default(true) }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
      outputSchema: rollRow
    },
    ({ rollId, starred }) => result(db().setStarred(rollId, starred))
  );

  server.registerTool(
    'get_roll_image',
    {
      title: 'Show a stored roll',
      description:
        'Return the PNG stored with a roll. Pass "width" to re-render at another size from its recipe revision and seed using the roll\'s exact pinned engine. A missing engine fails with isError (omit width to retrieve stored PNG). This does not upgrade or rewrite the stored roll.',
      inputSchema: z.object({ rollId: z.string().min(1), width: previewWidth.optional() }),
      annotations: { readOnlyHint: true, idempotentHint: true },
      outputSchema: rollRow
    },
    withRecipeErrors(({ rollId, width }) => {
      const { roll, png } = db().getRollPng(rollId);
      if (width === undefined || width === roll.pngWidth) return result(roll, [image(png)]);
      const { recipe } = db().getRevision(roll.recipe, roll.revision);
      const scene = generatePinned(recipe, roll.seed, roll.engineVersion, {
        rollId,
        width,
        recoveryHint: MCP_RERENDER_RECOVERY_HINT
      });
      return result(roll, [image(renderPng(renderSvg(scene), { width }))]);
    })
  );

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
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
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

  server.registerTool(
    'upgrade_roll',
    {
      title: 'Upgrade a roll to another engine',
      description:
        'Re-roll a stored roll with a retained engine into a new child roll (default: this engine), creating a new revision when the source pin differs. The new roll keeps the source seed and sets parentRollId to the source. The original revision, roll, seed, pin, and PNG are unchanged.',
      inputSchema: z.object({
        rollId: z.string().min(1),
        engineVersion: z.string().min(1).default(ENGINE_VERSION).describe('Target retained engine SemVer')
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      outputSchema: z.object({
        originalRollId: z.string(),
        originalRevision: z.number(),
        originalEngineVersion: z.string(),
        rollId: z.string(),
        recipe: z.string(),
        revision: z.number(),
        engineVersion: z.string(),
        createdRevision: z.boolean(),
        seed: z.string(),
        parentRollId: z.string().nullable()
      })
    },
    withRecipeErrors(({ rollId, engineVersion }) => {
      assertReleasedEngine(engineVersion);
      const { roll: source } = db().getRollPng(rollId);
      const sourceRevision = db().getRevision(source.recipe, source.revision);
      const scene = generate(sourceRevision.recipe, source.seed, engineVersion);
      const png = renderPng(renderSvg(scene));
      const upgraded = db().upgradeRoll({
        rollId,
        engineVersion: scene.engineVersion,
        itemCount: scene.items.length,
        png,
        pngWidth: sourceRevision.recipe.canvas.width
      });
      return result(
        {
          originalRollId: source.id,
          originalRevision: source.revision,
          originalEngineVersion: source.engineVersion,
          rollId: upgraded.roll.id,
          recipe: upgraded.roll.recipe,
          revision: upgraded.revision.revision,
          engineVersion: upgraded.roll.engineVersion,
          createdRevision: upgraded.createdRevision,
          seed: upgraded.roll.seed,
          parentRollId: upgraded.roll.parentRollId
        },
        [image(png)]
      );
    })
  );

  return server;
}
