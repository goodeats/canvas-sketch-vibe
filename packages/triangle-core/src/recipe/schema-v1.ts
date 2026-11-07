// Additive optional fields and new basis values whose absence keeps old behavior stay in this file
// (`versioning` skill). Renames, removals, or changed defaults go through schema-v2 + a migration.
// Omitted-field defaults are frozen by fixtures/schemas/v1/applied-defaults.json.
import { z } from 'zod';

export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected a #rrggbb color');

export const compassDirection = z.enum(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);

/** Degrees clockwise from pointing up, or a compass direction. */
export const rotation = z.union([z.number(), compassDirection]);

const templateDesign = z.strictObject({
  shape: z.literal('triangle')
});

const layoutDesign = z.discriminatedUnion('style', [
  z.strictObject({
    style: z.literal('random'),
    count: z.int().min(1).max(200_000)
  }),
  z.strictObject({
    style: z.literal('grid'),
    rows: z.int().min(2).max(1000),
    columns: z.int().min(2).max(1000)
  })
]);

const sizeDesign = z
  .strictObject({
    min: z.number().positive(),
    max: z.number().positive(),
    format: z.enum(['percent', 'pixel']).default('percent'),
    basis: z.enum(['canvas-width', 'canvas-height']).default('canvas-width')
  })
  .refine((size) => size.max >= size.min, { message: 'max must be >= min', path: ['max'] });

const sharedColorDesigns = [
  z.strictObject({ basis: z.literal('none') }),
  z.strictObject({ basis: z.literal('defined'), color: hexColor }),
  z.strictObject({ basis: z.literal('random') }),
  z.strictObject({ basis: z.literal('palette-selected') }),
  z.strictObject({ basis: z.literal('palette-random') }),
  z.strictObject({ basis: z.literal('palette-loop') }),
  z.strictObject({ basis: z.literal('palette-loop-reverse') })
] as const;

const colorDesign = z.discriminatedUnion('basis', sharedColorDesigns);

const fillDesign = z.discriminatedUnion('basis', [
  ...sharedColorDesigns,
  z.strictObject({
    basis: z.literal('match-stroke'),
    colors: z.array(hexColor).min(1)
  })
]);

const lineDesign = z.strictObject({
  width: z.number().min(0),
  format: z.enum(['percent', 'pixel']).default('pixel'),
  basis: z.enum(['size', 'canvas-width', 'canvas-height']).default('size')
});

const rotationValues = z.array(rotation).min(1);

const rotateDesign = z.discriminatedUnion('basis', [
  z.strictObject({ basis: z.literal('defined'), value: rotation }),
  z.strictObject({
    basis: z.literal('random'),
    min: z.number().default(0),
    max: z.number().default(360)
  }),
  z.strictObject({ basis: z.literal('values-random'), values: rotationValues }),
  z.strictObject({ basis: z.literal('values-loop'), values: rotationValues }),
  z.strictObject({ basis: z.literal('values-loop-reverse'), values: rotationValues })
]);

const designs = z.strictObject({
  template: templateDesign.default({ shape: 'triangle' }),
  layout: layoutDesign,
  size: sizeDesign,
  palette: z.array(hexColor).min(1),
  fill: fillDesign,
  stroke: colorDesign.default({ basis: 'none' }),
  line: lineDesign.default({ width: 1, format: 'pixel', basis: 'size' }),
  rotate: rotateDesign.default({ basis: 'defined', value: 0 })
});

export const layerBlend = z.enum(['normal', 'multiply', 'screen']);

const layoutFrame = z
  .strictObject({
    x: z.number().finite().default(0),
    y: z.number().finite().default(0),
    width: z.number().finite().positive().default(100),
    height: z.number().finite().positive().default(100),
    format: z.enum(['percent', 'pixel']).default('percent')
  })
  .refine((frame) => frame.format === 'pixel' || (frame.x >= -1000 && frame.x <= 1000), {
    path: ['x'],
    message: 'percent frame x must be between -1000 and 1000'
  })
  .refine((frame) => frame.format === 'pixel' || (frame.y >= -1000 && frame.y <= 1000), {
    path: ['y'],
    message: 'percent frame y must be between -1000 and 1000'
  })
  .refine((frame) => frame.format === 'pixel' || frame.width <= 1000, {
    path: ['width'],
    message: 'percent frame width must be at most 1000'
  })
  .refine((frame) => frame.format === 'pixel' || frame.height <= 1000, {
    path: ['height'],
    message: 'percent frame height must be at most 1000'
  })
  .refine((frame) => frame.format === 'percent' || (frame.x >= -200_000 && frame.x <= 200_000), {
    path: ['x'],
    message: 'pixel frame x must be between -200000 and 200000'
  })
  .refine((frame) => frame.format === 'percent' || (frame.y >= -200_000 && frame.y <= 200_000), {
    path: ['y'],
    message: 'pixel frame y must be between -200000 and 200000'
  })
  .refine((frame) => frame.format === 'percent' || frame.width <= 200_000, {
    path: ['width'],
    message: 'pixel frame width must be at most 200000'
  })
  .refine((frame) => frame.format === 'percent' || frame.height <= 200_000, {
    path: ['height'],
    message: 'pixel frame height must be at most 200000'
  });

const layer = z.strictObject({
  name: z.string().min(1).optional(),
  opacity: z.number().finite().min(0).max(1).optional(),
  blend: layerBlend.optional(),
  frame: layoutFrame.optional(),
  designs
});

export const recipeV1 = z.strictObject({
  schemaVersion: z.literal(1),
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  canvas: z.strictObject({
    width: z.int().min(1).max(20_000),
    height: z.int().min(1).max(20_000),
    background: hexColor
  }),
  layers: z.array(layer).min(1).max(8, 'schemaVersion 1 supports at most 8 layers')
});

export type RecipeV1Input = z.input<typeof recipeV1>;
export type RecipeV1 = z.output<typeof recipeV1>;
