import { z } from 'zod';

export const templateDesign = z.strictObject({
  shape: z.literal('triangle')
});

// Additive optional layout jitter (engine 2.6.0). Absence keeps every earlier
// engine's exact cell placement. Jitter blends each stable cell centre toward a
// seeded random position; only the position changes, never the cell index.
const layoutJitter = z
  .number()
  .finite()
  .min(0)
  .max(1)
  .describe(
    'Optional seeded position jitter for a structured layout (engine 2.6.0). 0 (or omitted) is exactly the stable cell centre; 1 blends fully toward a random position inside the layer frame. Values between blend linearly. The cell index stays the same for triangle N. Jitter draws from seed:layerN:position only when it is greater than 0. Older pins reject jitter.'
  );

export const layoutDesign = z.discriminatedUnion('style', [
  z.strictObject({
    style: z.literal('random'),
    count: z.int().min(1).max(200_000)
  }),
  z
    .strictObject({
      style: z.literal('grid'),
      rows: z.int().min(2).max(1000),
      columns: z.int().min(2).max(1000),
      jitter: layoutJitter.optional()
    })
    .describe(
      'Rows × columns stable cells. Triangle index N maps to cell N (row-major, cell centres on the frame edges), so N stays put across frames and, at jitter 0, across seeds. Optional jitter (engine 2.6.0) blends each cell centre toward a seeded random point without changing N.'
    ),
  z
    .strictObject({
      style: z.literal('tessellate'),
      columns: z.int().min(2).max(1000),
      jitter: layoutJitter.optional()
    })
    .describe(
      'Edge-to-edge tessellation: an edge-sharing mesh of alternating up/down equilateral triangles filling the layer frame (engine 1.5.0+). Side s = 2 × frame width / columns; rows = ceil(frame height / (s·√3/2)); (columns + 1) × rows items, at most 200000. Triangle index N maps to a stable mesh cell across frames and, at jitter 0, across seeds. Fixes side and rotation: size is ignored and rotate must be omitted or {basis:"defined", value:0} (compass "N" is accepted as 0). Optional jitter (engine 2.6.0) moves the centre, not the cell index. Engine 2.8.0 clips framed tessellate layers to the layer frame so overhanging edge tiles do not spill past it; unframed tessellate and other layouts stay unclipped.'
    )
]);

export const sizeDesign = z
  .strictObject({
    min: z.number().positive(),
    max: z.number().positive(),
    format: z.enum(['percent', 'pixel']).default('percent'),
    basis: z.enum(['canvas-width', 'canvas-height']).default('canvas-width')
  })
  .refine((size) => size.max >= size.min, { message: 'max must be >= min', path: ['max'] })
  .describe(
    'Triangle side length range. Required and validated for every layout, but ignored under layout "tessellate", where the lattice fixes every side.'
  );
