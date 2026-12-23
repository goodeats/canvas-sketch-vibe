import { z } from 'zod';
import { hexColor, rotation } from './schema-primitives.js';

// Additive basis on schemaVersion 1. Absence keeps every previous color basis.
// `range` is engine 1.7.0. A schemaVersion bump would be required only if an existing
// basis stopped parsing or changed meaning; if review disagrees, fall back to schema-v2
// plus an identity migration. Engines 1.0.0–1.6.0 throw on this basis.
const rangeColorDesign = z
  .strictObject({
    basis: z.literal('range'),
    from: hexColor,
    to: hexColor
  })
  .describe(
    "Per-triangle color on the OKLCH segment from `from` to `to` (engine 1.7.0). t is uniform on [0, 1) from seed:layerN:fill or seed:layerN:stroke, and that draw happens only when this basis is used. Hue takes the short arc; an endpoint with chroma below 1e-4 uses the other endpoint's hue. Gamut: linear sRGB clip to [0, 1], then nearest 8-bit lowercase hex. t=0 is `from` and t=1 is `to`. Equal endpoints stay that color. Engines before 1.7.0 reject this basis."
  );

const paletteSkip = { skip: z.boolean().optional() };
const randomPaletteSkip = { ...paletteSkip, skipWeight: z.number().positive().optional() };

const sharedColorDesigns = [
  z.strictObject({ basis: z.literal('none') }),
  z.strictObject({ basis: z.literal('defined'), color: hexColor }),
  z.strictObject({ basis: z.literal('random') }),
  z.strictObject({ basis: z.literal('palette-selected') }),
  z.strictObject({ basis: z.literal('palette-random'), ...randomPaletteSkip }),
  z.strictObject({ basis: z.literal('palette-loop'), ...paletteSkip }),
  z.strictObject({ basis: z.literal('palette-loop-reverse'), ...paletteSkip }),
  z.strictObject({ basis: z.literal('pixel') }),
  rangeColorDesign
] as const;

export const colorDesign = z.discriminatedUnion('basis', sharedColorDesigns);

export const fillDesign = z.discriminatedUnion('basis', [
  ...sharedColorDesigns,
  z
    .strictObject({
      basis: z.literal('match-stroke'),
      colors: z.array(hexColor).min(1)
    })
    .describe(
      'Fill with this triangle\'s sampled stroke and draw no fill t. Discrete strokes fill only when the hex is in colors (case-insensitive), else none. A stroke basis "range" is copied for every triangle (engine 2.0.0); interpolated hexes are not members of colors. Engine 1.7.0 applied the colors list to range strokes and left those interiors unfilled. Engine 1.0.0 rejects this basis.'
    )
]);

const lineWidthRange = z
  .strictObject({
    min: z.number().finite().min(0),
    max: z.number().finite().min(0)
  })
  .refine((width) => width.max >= width.min, { message: 'max must be >= min', path: ['max'] });

// Additive union on schemaVersion 1: a number keeps the previous fixed width (and the omitted default).
// `{ min, max }` is engine 1.6.0. A schemaVersion bump would be required only if the number form
// stopped parsing or changed meaning; if review disagrees, fall back to schema-v2 plus an identity migration.
export const lineDesign = z
  .strictObject({
    width: z.union([z.number().finite().min(0), lineWidthRange]),
    format: z.enum(['percent', 'pixel']).default('pixel'),
    basis: z.enum(['size', 'canvas-width', 'canvas-height']).default('size')
  })
  .describe(
    "Outline width (engine 1.6.0+ accepts a per-triangle range). width is a finite number >= 0, or {min, max} with finite min >= 0 and max >= min, sampled uniformly per triangle on seed:layerN:line. format is pixel (default) or percent. basis is size (default; percent of that triangle's sampled side), canvas-width, or canvas-height. A fixed number draws no line-stream value. {min, max} with min === max matches that fixed number. Engines before 1.6.0 accept only a fixed number."
  );

/** Max paints in `designs.fills` or `designs.strokes` (engine 2.11.0). */
export const PAINT_LIST_LIMIT = 8;

const paintId = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/)
  .describe(
    'Stable paint stream key (engine 2.11.0). Set id on every paint in the list, or on none. The stream is seed:layerN:fill:<id> (stroke and line use the same id). Omit every id to key streams by array index.'
  );

const paintLabel = z
  .string()
  .min(1)
  .max(64)
  .describe('Optional human label for a paint (engine 2.12.0). Does not affect streams or output.');

const paintOpacity = z
  .number()
  .finite()
  .min(0)
  .max(1)
  .describe('Paint opacity from 0 to 1 (engine 2.11.0). Omitted is 1. Hidden paints are skipped instead.');

const paintHidden = z
  .boolean()
  .describe('When true, this paint is not drawn and does not draw from its stream (engine 2.11.0).');

const paintMeta = {
  id: paintId.optional(),
  label: paintLabel.optional(),
  opacity: paintOpacity.optional(),
  hidden: paintHidden.optional()
} as const;

/** One fill in `designs.fills` (engine 2.11.0). Same bases as `fill`, plus opacity, hidden, and id. */
export const fillPaint = z.discriminatedUnion('basis', [
  z.strictObject({ basis: z.literal('none'), ...paintMeta }),
  z.strictObject({ basis: z.literal('defined'), color: hexColor, ...paintMeta }),
  z.strictObject({ basis: z.literal('random'), ...paintMeta }),
  z.strictObject({ basis: z.literal('palette-selected'), ...paintMeta }),
  z.strictObject({ basis: z.literal('palette-random'), ...randomPaletteSkip, ...paintMeta }),
  z.strictObject({ basis: z.literal('palette-loop'), ...paletteSkip, ...paintMeta }),
  z.strictObject({ basis: z.literal('palette-loop-reverse'), ...paletteSkip, ...paintMeta }),
  z.strictObject({ basis: z.literal('pixel'), ...paintMeta }),
  z.strictObject({ basis: z.literal('range'), from: hexColor, to: hexColor, ...paintMeta }),
  z.strictObject({
    basis: z.literal('match-stroke'),
    colors: z.array(hexColor).min(1),
    ...paintMeta
  })
]);

/** One stroke in `designs.strokes` (engine 2.11.0). Optional `line` overrides `designs.line` for this paint. */
export const strokePaint = z.discriminatedUnion('basis', [
  z.strictObject({ basis: z.literal('none'), line: lineDesign.optional(), ...paintMeta }),
  z.strictObject({
    basis: z.literal('defined'),
    color: hexColor,
    line: lineDesign.optional(),
    ...paintMeta
  }),
  z.strictObject({ basis: z.literal('random'), line: lineDesign.optional(), ...paintMeta }),
  z.strictObject({ basis: z.literal('palette-selected'), line: lineDesign.optional(), ...paintMeta }),
  z.strictObject({
    basis: z.literal('palette-random'),
    ...randomPaletteSkip,
    line: lineDesign.optional(),
    ...paintMeta
  }),
  z.strictObject({
    basis: z.literal('palette-loop'),
    ...paletteSkip,
    line: lineDesign.optional(),
    ...paintMeta
  }),
  z.strictObject({
    basis: z.literal('palette-loop-reverse'),
    ...paletteSkip,
    line: lineDesign.optional(),
    ...paintMeta
  }),
  z.strictObject({ basis: z.literal('pixel'), line: lineDesign.optional(), ...paintMeta }),
  z.strictObject({
    basis: z.literal('range'),
    from: hexColor,
    to: hexColor,
    line: lineDesign.optional(),
    ...paintMeta
  })
]);

const rotationValues = z.array(rotation).min(1);

export const rotateDesign = z.discriminatedUnion('basis', [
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
