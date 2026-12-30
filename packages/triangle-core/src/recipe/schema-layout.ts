import { z } from 'zod';
import { chevron, nested, regular } from '../engines/shapes-v2-21-0.js';
import { rotation } from './schema-primitives.js';
export const templateDesign = z.discriminatedUnion('shape', [
  z.strictObject({ shape: z.literal('triangle') }),
  z.strictObject({ shape: z.literal(nested.id), params: nested.params }),
  z.strictObject({ shape: z.literal(chevron.id), params: chevron.params }),
  z.strictObject({ shape: z.literal(regular.id), params: regular.params })
]);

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

// Additive optional tessellate lattice angle (engine 2.9.0). Absence keeps every
// earlier engine's axis-aligned mesh. Degrees clockwise from up, or compass
// (N=0), matching designs.rotate. The whole lattice and every tile rotate about
// the layer frame centre by the same angle so shared edges stay seamless.
const tessellateAngle = rotation.describe(
  'Optional lattice angle for tessellate (engine 2.9.0). Degrees clockwise from up, or a compass direction (N=0, NE=45, …). The mesh and every tile rotate together about the layer frame centre; omitted or 0 matches the axis-aligned lattice. Older pins reject angle.'
);

export const cellSkip = {
  skipRatio: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe(
      'Probability of hiding each cell (default 0, engine 2.16.0+). Surviving cells retain their indices and paints.'
    ),
  skipSeed: z
    .string()
    .min(1)
    .optional()
    .describe(
      'Share a mask across matching layouts with the same seed and ratio. Defaults to the roll seed and layer index.'
    )
};

const scale = z.number().min(0.01).max(100).default(3);
const angle = z.number().min(-360).max(360).default(0);
const coordinate = z.number().min(0).max(1).default(0.5);
const flowField = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('noise'), scale, octaves: z.int().min(1).max(8).default(3) }),
  z.strictObject({ type: z.literal('linear'), scale, angle }),
  z.strictObject({ type: z.literal('wave'), scale, angle }),
  z.strictObject({
    type: z.literal('radial'),
    scale,
    center: z.strictObject({ x: coordinate, y: coordinate }).default({ x: 0.5, y: 0.5 })
  })
]);

export const flowLayout = z
  .strictObject({
    style: z.literal('flow'),
    count: z.int().min(1).max(200000).default(500),
    field: flowField.default({ type: 'noise', scale: 3, octaves: 3 }),
    strength: z.number().min(0).max(4).default(1),
    steps: z.int().min(1).max(64).default(12),
    stepSize: z.number().min(0).max(0.1).default(0.01),
    alignToTangent: z.boolean().default(false)
  })
  .describe(
    'Engine 2.20.0+. Advect seeded particles in the layer frame. Explicit rotate overrides tangent alignment.'
  );

export const layoutDesign = z.discriminatedUnion('style', [
  flowLayout,
  z.strictObject({
    style: z.literal('random'),
    count: z.int().min(1).max(200_000)
  }),
  z
    .strictObject({
      style: z.literal('grid'),
      ...cellSkip,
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
      ...cellSkip,
      columns: z.int().min(2).max(1000),
      jitter: layoutJitter.optional(),
      angle: tessellateAngle.optional()
    })
    .describe(
      'Edge-to-edge tessellation: an edge-sharing mesh of alternating up/down equilateral triangles filling the layer frame (engine 1.5.0+). Side s = 2 × frame width / columns; rows = ceil(frame height / (s·√3/2)); (columns + 1) × rows items, at most 200000. Triangle index N maps to a stable mesh cell across frames and, at jitter 0, across seeds. Fixes side and rotation: size is ignored and rotate must be omitted or {basis:"defined", value:0} (compass "N" is accepted as 0). Optional jitter (engine 2.6.0) moves the centre, not the cell index. Engine 2.8.0 clips framed tessellate layers to the layer frame so overhanging edge tiles do not spill past it; unframed tessellate and other layouts stay unclipped. Engine 2.9.0 optional angle (degrees or compass, N=0) rotates the whole lattice about the frame centre; tiles are generated over the rotated frame AABB then clipped.'
    ),
  z
    .strictObject({
      style: z.literal('sierpinski'),
      ...cellSkip,
      depth: z.int().min(0).default(4)
    })
    .describe(
      'Classic Sierpinski gasket (engine 2.15.0): one equilateral triangle fitted to the layer frame and centered; connect midpoints, drop the middle, recurse on the three corners. Depth 0 is the root alone; item count is 3^depth (at most 200000, so depth above 11 is rejected). Triangle index N is depth-first over top, bottom-left, bottom-right so N stays stable. No RNG draws. Fixes side and rotation: size is ignored and rotate must be omitted or {basis:"defined", value:0} (compass "N" is accepted as 0). Older pins reject sierpinski.'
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
    'Triangle side length range. Required and validated for every layout, but ignored under layout "tessellate" and "sierpinski", where the lattice fixes every side.'
  );
