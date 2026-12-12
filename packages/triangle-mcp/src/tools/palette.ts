import { z } from 'zod';
import { type RegisterTools, result, storedName } from '../server-helpers.js';

const paletteRow = z.object({
  id: z.string(),
  kind: z.literal('palette'),
  name: z.string(),
  colors: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
  linkCount: z.number()
});
const paletteColors = z
  .array(z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected a #rrggbb color'))
  .min(1)
  .describe('Ordered #rrggbb list copied into designs.palette');
const applyMode = z
  .enum(['copy', 'link'])
  .default('copy')
  .describe(
    'copy (default): unlinked snapshot into the layer palette. link: also keep a live reference outside the recipe schema so later palette edits can push new revisions; already-saved rolls stay on their old hex snapshot.'
  );

export const registerListPalettes: RegisterTools = (server, ctx) => {
  const { db } = ctx;
  server.registerTool(
    'list_palettes',
    {
      title: 'List named palettes',
      description:
        'Saved named palettes (saved designs v1, kind palette). Colors are #rrggbb lists. Live links to recipe layers are counted but stored outside recipe JSON.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: z.object({ palettes: z.array(paletteRow) })
    },
    () => result({ palettes: db().savedDesigns.listPalettes() })
  );
};

export const registerGetPalette: RegisterTools = (server, ctx) => {
  const { db } = ctx;
  server.registerTool(
    'get_palette',
    {
      title: 'Get a named palette',
      description: 'Return one saved named palette by name or id.',
      inputSchema: z.object({ name: z.string().min(1).describe('Palette name or id') }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: paletteRow
    },
    ({ name }) => result(db().savedDesigns.getPalette(name))
  );
};

export const registerSavePalette: RegisterTools = (server, ctx) => {
  const { db } = ctx;
  server.registerTool(
    'save_palette',
    {
      title: 'Save a named palette',
      description:
        'Create or overwrite a named palette. Overwrite propagates new colors into every live-linked recipe layer as a new revision; already-saved rolls keep their old snapshotted hex list.',
      inputSchema: z.object({
        name: z.string().min(1).describe('Palette name'),
        colors: paletteColors
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      },
      outputSchema: z.object({
        palette: paletteRow,
        created: z.boolean(),
        propagated: z.array(
          z.object({
            recipe: z.string(),
            layerIndex: z.number(),
            revision: z.number(),
            created: z.boolean()
          })
        )
      })
    },
    ({ name, colors }) => {
      const saved = db().savedDesigns.savePalette({ name, colors });
      return result({
        palette: saved.palette,
        created: saved.created,
        propagated: saved.propagated.map((row) => ({
          recipe: row.recipe,
          layerIndex: row.layerIndex,
          revision: row.revision,
          created: row.created
        }))
      });
    }
  );
};

export const registerRenamePalette: RegisterTools = (server, ctx) => {
  const { db } = ctx;
  server.registerTool(
    'rename_palette',
    {
      title: 'Rename a named palette',
      description: 'Rename a saved named palette. Live links stay attached by id.',
      inputSchema: z.object({
        name: z.string().min(1).describe('Current palette name or id'),
        newName: z.string().min(1).describe('New palette name')
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      },
      outputSchema: paletteRow
    },
    ({ name, newName }) => result(db().savedDesigns.renamePalette(name, newName))
  );
};

export const registerDeletePalette: RegisterTools = (server, ctx) => {
  const { db } = ctx;
  server.registerTool(
    'delete_palette',
    {
      title: 'Delete a named palette',
      description:
        'Delete a saved named palette and its live links. Linked recipes keep their last snapshotted designs.palette colors.',
      inputSchema: z.object({ name: z.string().min(1).describe('Palette name or id') }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false
      },
      outputSchema: z.object({ deleted: z.boolean(), name: z.string() })
    },
    ({ name }) => {
      db().savedDesigns.deletePalette(name);
      return result({ deleted: true, name });
    }
  );
};

export const registerApplyPalette: RegisterTools = (server, ctx) => {
  const { db } = ctx;
  server.registerTool(
    'apply_palette',
    {
      title: 'Apply a named palette to a recipe layer',
      description:
        "Copy a named palette into a stored recipe layer's designs.palette (new revision when colors change). mode=copy (default) is an unlinked snapshot; mode=link also stores a live reference outside the recipe schema so later palette edits can update the layer. Already-saved rolls are never rewritten.",
      inputSchema: z.object({
        name: z.string().min(1).describe('Palette name or id'),
        recipe: storedName,
        layerIndex: z.number().int().min(0).default(0),
        mode: applyMode
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      },
      outputSchema: z.object({
        palette: paletteRow,
        recipe: z.string(),
        recipeId: z.string(),
        layerIndex: z.number(),
        mode: z.enum(['copy', 'link']),
        revision: z.number(),
        engineVersion: z.string(),
        created: z.boolean(),
        colors: z.array(z.string())
      })
    },
    ({ name, recipe, layerIndex, mode }) =>
      result(
        db().savedDesigns.applyPalette({
          palette: name,
          recipe,
          layerIndex,
          mode
        })
      )
  );
};
