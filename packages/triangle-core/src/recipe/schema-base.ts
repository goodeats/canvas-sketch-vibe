import { z } from 'zod';
import { shapes } from '../engines/shapes-v2-21-0.js';
import { layerBlend } from './schema-layers.js';
import { templateDesign } from './schema-layout.js';
import { hexColor } from './schema-primitives.js';
import { surface } from './schema-surface.js';

const lockTrait = z.enum(['position', 'size', 'rotation', 'fill', 'stroke', 'line']);

const baseSceneItem = z
  .strictObject({
    shape: z.enum(['triangle', ...shapes.map((s) => s.id)]),
    params: z.union(shapes.map((s) => s.params)).optional(),
    layer: z.int().min(0),
    id: z.string().min(1),
    x: z.number().finite(),
    y: z.number().finite(),
    size: z.number().finite(),
    rotation: z.number().finite(),
    fill: z.union([hexColor, z.null()]),
    stroke: z.union([hexColor, z.null()]),
    lineWidth: z.number().finite().min(0)
  })
  .refine(
    ({ shape, params }) =>
      templateDesign.safeParse(params === undefined ? { shape } : { shape, params }).success,
    'Invalid base shape parameters'
  );

const baseSceneLayer = z.strictObject({
  index: z.int().min(0),
  name: z.string().min(1).optional(),
  opacity: z.number().finite().min(0).max(1),
  blend: layerBlend
});

const baseScene = z.strictObject({
  sceneVersion: z.int().min(1),
  engineVersion: z.string().min(1),
  surfacePalette: z.array(hexColor).optional(),
  surface: surface.optional(),
  schemaVersion: z.int().min(1),
  seed: z.string().min(1),
  canvas: z.strictObject({
    width: z.int().min(1).max(20_000),
    height: z.int().min(1).max(20_000),
    background: hexColor
  }),
  layers: z.array(baseSceneLayer).optional(),
  items: z.array(baseSceneItem)
});

/**
 * Start generate from a previous resolved scene and pin chosen traits (engine 2.2.0).
 * Absent `base` keeps every earlier engine's output. Engines before 2.2.0 reject this field.
 * Match by item `id` / layer+index slot; extras in the base are dropped; slots beyond the
 * base generate fresh. Optional `ids` locks only that subset.
 */
export const recipeBase = z
  .strictObject({
    scene: baseScene,
    lock: z.array(lockTrait).min(1),
    ids: z.array(z.string().min(1)).optional()
  })
  .describe(
    'Inline resolved scene used as a generate base (engine 2.2.0). lock lists traits to copy per matched item (position, size, rotation, fill, stroke, line). Unlocked traits draw as usual, including pixel sampling from a new designs.image. Optional ids limits locking to those base item ids; other slots generate fresh. Engines before 2.2.0 reject base.'
  );
