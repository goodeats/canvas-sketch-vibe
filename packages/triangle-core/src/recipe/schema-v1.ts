// Additive optional fields and new basis values whose absence keeps old behavior stay in the
// live schema modules re-exported here (`versioning` skill). Renames, removals, or changed
// defaults go through schema-v2 + a migration. Omitted-field defaults are frozen by
// fixtures/schemas/v1/applied-defaults.json.
//
// Live Zod pieces live in cohesive modules under this directory; this file keeps the public
// recipeV1 surface and re-exports every previously public symbol so callers keep importing
// from schema-v1.ts.

import { z } from 'zod';
import { recipeBase } from './schema-base.js';
import { layer } from './schema-layers.js';
import { hexColor } from './schema-primitives.js';
import { surface } from './schema-surface.js';

export type { FieldDesign, FieldTarget } from './schema-fields.js';
export { layerBlend } from './schema-layers.js';
export {
  asPaletteEntries,
  normalizePaletteEntries,
  type PaletteEntry,
  paletteColors,
  paletteEntry,
  paletteEntryColors,
  paletteHasWeightedEntries,
  pickWeightedPaletteColor,
  type WeightedPaletteEntry,
  weightedPaletteEntry
} from './schema-palette.js';
export { type PixelCondition, pixelCondition } from './schema-pixel-condition.js';
export {
  compassDirection,
  hexColor,
  rotation
} from './schema-primitives.js';

export const recipeV1 = z.strictObject({
  surface: surface.optional(),
  style: z
    .strictObject({ id: z.string().min(1), name: z.string().min(1).max(80), updatedAt: z.iso.datetime() })
    .optional(),
  schemaVersion: z.literal(1),
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  canvas: z.strictObject({
    width: z.int().min(1).max(20_000),
    height: z.int().min(1).max(20_000),
    background: hexColor
  }),
  layers: z.array(layer).min(1).max(8, 'schemaVersion 1 supports at most 8 layers'),
  base: recipeBase.optional()
});

export type RecipeV1Input = z.input<typeof recipeV1>;
export type RecipeV1 = z.output<typeof recipeV1>;
