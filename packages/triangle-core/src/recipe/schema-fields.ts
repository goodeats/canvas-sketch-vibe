import { z } from 'zod';

// Additive optional `designs.fields` (engine 2.5.0). Each field samples a scalar at
// a triangle's normalized (x, y) and modulates one design target. Absence keeps every
// earlier engine's output byte-identical. The engine-pin gate lives in
// `parse-recipe.ts` (`ENGINE_FEATURE_GATES` / `assertEngineFeatureGates`), not inside a frozen engine file.
const fieldTarget = z.enum(['size', 'rotation', 'colour', 'density']);

const fieldRange = z
  .strictObject({
    min: z.number().finite(),
    max: z.number().finite()
  })
  .refine((range) => range.max >= range.min, { message: 'max must be >= min', path: ['max'] });

const fieldBase = {
  target: fieldTarget,
  range: fieldRange
} as const;

const noiseField = z
  .strictObject({
    type: z.literal('noise'),
    ...fieldBase,
    scale: z.number().finite().positive().max(1000),
    octaves: z.int().min(1).max(8)
  })
  .describe(
    'Seeded fractal value noise (engine 2.5.0). scale is the noise frequency in normalized canvas units (0..1 spans one cell at scale 1); octaves is 1..8, each step doubling frequency and halving amplitude. The result is normalized to [0, 1] before range maps it.'
  );

const radialField = z
  .strictObject({
    type: z.literal('radial'),
    ...fieldBase,
    centre: z
      .strictObject({
        x: z.number().finite().min(0).max(1).default(0.5),
        y: z.number().finite().min(0).max(1).default(0.5)
      })
      .default({ x: 0.5, y: 0.5 })
  })
  .describe(
    'Distance from centre in normalized canvas coordinates, divided by the farthest canvas corner and clamped to [0, 1] (engine 2.5.0). centre defaults to the canvas middle.'
  );

const linearField = z
  .strictObject({
    type: z.literal('linear'),
    ...fieldBase,
    angle: z.number().finite()
  })
  .describe(
    'Position along a direction: 0 at the lower edge and 1 at the upper edge for angle 0, increasing clockwise from pointing up like designs.rotate (engine 2.5.0). The projection is normalized over the canvas so the result is always [0, 1]. angle 180 ramps downward; angle 90 ramps left to right.'
  );

const waveField = z
  .strictObject({
    type: z.literal('wave'),
    ...fieldBase,
    angle: z.number().finite(),
    frequency: z.number().finite().positive().max(100).default(1),
    phase: z.number().finite().min(0).max(1).default(0),
    easing: z
      .literal('smootherstep')
      .optional()
      .describe('Engine 2.14.0: smooth the wave near its peaks and troughs. Omit for the original sine.')
  })
  .describe(
    'Sine wave along the linear field direction (engine 2.5.0): 0.5 + 0.5·sin(2π(frequency·t + phase)), where t is the normalized linear position. frequency is cycles across that span (default 1); phase is a fraction of a cycle in 0..1 (default 0). The result is always [0, 1].'
  );

export const fieldDesign = z.discriminatedUnion('type', [noiseField, radialField, linearField, waveField]);

export type FieldDesign = z.output<typeof fieldDesign>;
export type FieldTarget = FieldDesign['target'];
