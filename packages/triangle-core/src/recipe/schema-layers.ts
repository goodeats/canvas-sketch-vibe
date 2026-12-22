import { z } from 'zod';
import {
  DESIGN_LIST_LIMIT,
  imageStackEntry,
  layoutStackEntry,
  lineStackEntry,
  paletteStackEntry,
  placementStackEntry,
  rotateStackEntry,
  sizeStackEntry,
  toneStackEntry,
  topmostVisibleEntry
} from './schema-design-lists.js';
import { fieldDesign } from './schema-fields.js';
import { imageDesign } from './schema-image.js';
import { layoutDesign, sizeDesign, templateDesign } from './schema-layout.js';
import { paletteColors } from './schema-palette.js';
import { placementDesign } from './schema-placement.js';
import { rotation } from './schema-primitives.js';
import {
  colorDesign,
  fillDesign,
  fillPaint,
  lineDesign,
  PAINT_LIST_LIMIT,
  rotateDesign,
  strokePaint
} from './schema-style.js';
import { toneDesign } from './schema-tone.js';

/**
 * Optional per-layer content transform (engine 2.10.0). Absence keeps every earlier
 * engine's unrotated layout. `rotate` turns the whole layer about the frame centre
 * (degrees clockwise from up, or compass with N=0). It adds to tessellate
 * `layout.angle` and to per-item `designs.rotate` / field rotation.
 */
export const layerTransform = z
  .strictObject({
    rotate: rotation.describe(
      'Layer content rotation (engine 2.10.0). Degrees clockwise from up, or a compass direction (N=0, NE=45, …). Rotates every item about the layer frame centre; layouts that fill the frame generate over the rotated frame AABB then clip. Adds to tessellate layout.angle and to per-item designs.rotate. 0 or compass N matches the unrotated layout. Older pins reject transform.rotate.'
    )
  })
  .describe(
    'Optional per-layer transform (engine 2.10.0). rotate turns the layer content about the frame centre for any layout.'
  );

function checkListIds(
  entries: ReadonlyArray<{ id?: string }> | undefined,
  path: string,
  ctx: z.RefinementCtx,
  kind: 'paint' | 'entry' = 'entry'
) {
  if (entries === undefined) return;
  const ids = entries.map((entry) => entry.id).filter((id): id is string => id !== undefined);
  if (ids.length !== 0 && ids.length !== entries.length) {
    ctx.addIssue({
      code: 'custom',
      path: [path],
      message:
        kind === 'paint'
          ? `${path} must set id on every paint or on none, so each stream key stays unambiguous`
          : `${path} must set id on every entry or on none`
    });
  }
  if (new Set(ids).size !== ids.length) {
    ctx.addIssue({
      code: 'custom',
      path: [path],
      message: kind === 'paint' ? `${path} paint ids must be unique` : `${path} ids must be unique`
    });
  }
}

const designListDescribe = (name: string, detail: string) =>
  `Stacked ${name} variants (engine 2.12.0). Index 0 is the bottom of the stack; the topmost visible entry wins. Each entry may set id, label, and hidden. Hidden entries stay in the recipe and do not change RNG or output; when every entry is hidden the singular ${name} field is used. Absent keeps the singular field. Pins before 2.12.0 reject this field. ${detail}`;

export const designs = z
  .strictObject({
    template: templateDesign.default({ shape: 'triangle' }),
    layout: layoutDesign,
    layouts: z
      .array(layoutStackEntry)
      .min(1)
      .max(DESIGN_LIST_LIMIT)
      .optional()
      .describe(
        designListDescribe(
          'layout',
          'Same shapes as designs.layout. Singular layout stays required as the all-hidden fallback.'
        )
      ),
    size: sizeDesign,
    sizes: z
      .array(sizeStackEntry)
      .min(1)
      .max(DESIGN_LIST_LIMIT)
      .optional()
      .describe(
        designListDescribe(
          'size',
          'Same shape as designs.size. Singular size stays required as the all-hidden fallback.'
        )
      ),
    palette: paletteColors.describe(
      'Palette colors for palette-* bases. Each entry is `#rrggbb` (weight 1) or `{ color, weight }` (engine 2.13.0). palette-random picks by cumulative weight with one RNG draw; palette-selected and palette-loop* use color order and ignore weights. Pins before 2.13.0 reject object entries. Repeating a hex remains a valid equal-weight shorthand.'
    ),
    palettes: z
      .array(paletteStackEntry)
      .min(1)
      .max(DESIGN_LIST_LIMIT)
      .optional()
      .describe(
        designListDescribe(
          'palette',
          'Each entry has colors (`#rrggbb` or `{ color, weight }` from engine 2.13.0). Singular palette stays required as the all-hidden fallback.'
        )
      ),
    fill: fillDesign,
    stroke: colorDesign.default({ basis: 'none' }),
    fills: z
      .array(fillPaint)
      .min(1)
      .max(PAINT_LIST_LIMIT)
      .optional()
      .describe(
        'Stacked fills, bottom to top (engine 2.11.0). Index 0 is drawn first. Each paint may set opacity (0..1, default 1), hidden, id, and label (2.12.0). When set, designs.fill must be {basis:"none"}. Absent keeps the singular fill. Pins before 2.11.0 reject this field.'
      ),
    strokes: z
      .array(strokePaint)
      .min(1)
      .max(PAINT_LIST_LIMIT)
      .optional()
      .describe(
        'Stacked strokes, bottom to top (engine 2.11.0). Index 0 is drawn first, after every fill. Each paint may set opacity, hidden, id, label (2.12.0), and an optional line that overrides designs.line for that paint. When set, designs.stroke must be {basis:"none"}. Absent keeps the singular stroke. Pins before 2.11.0 reject this field.'
      ),
    line: lineDesign.default({ width: 1, format: 'pixel', basis: 'size' }),
    lines: z
      .array(lineStackEntry)
      .min(1)
      .max(DESIGN_LIST_LIMIT)
      .optional()
      .describe(
        designListDescribe(
          'line',
          'Same shape as designs.line. Singular line stays as the all-hidden fallback (and the default stroke-list line).'
        )
      ),
    rotate: rotateDesign.default({ basis: 'defined', value: 0 }),
    rotates: z
      .array(rotateStackEntry)
      .min(1)
      .max(DESIGN_LIST_LIMIT)
      .optional()
      .describe(
        designListDescribe(
          'rotate',
          'Same bases as designs.rotate. Singular rotate stays as the all-hidden fallback.'
        )
      ),
    image: imageDesign.optional(),
    images: z
      .array(imageStackEntry)
      .min(1)
      .max(DESIGN_LIST_LIMIT)
      .optional()
      .describe(
        designListDescribe(
          'image',
          'Same shape as designs.image. When every entry is hidden, singular image is used when present.'
        )
      ),
    placement: placementDesign.optional(),
    placements: z
      .array(placementStackEntry)
      .min(1)
      .max(DESIGN_LIST_LIMIT)
      .optional()
      .describe(
        designListDescribe(
          'placement',
          'Same shape as designs.placement. When every entry is hidden, singular placement is used when present.'
        )
      ),
    tone: toneDesign.optional(),
    tones: z
      .array(toneStackEntry)
      .min(1)
      .max(DESIGN_LIST_LIMIT)
      .optional()
      .describe(
        designListDescribe(
          'tone',
          'Same shape as designs.tone. When every entry is hidden, singular tone is used when present.'
        )
      ),
    fields: z.array(fieldDesign).min(1).max(8).optional()
  })
  .superRefine((value, ctx) => {
    const effectiveLayout = topmostVisibleEntry(value.layouts) ?? value.layout;
    const effectiveRotate = topmostVisibleEntry(value.rotates) ?? value.rotate;
    const effectivePlacement = topmostVisibleEntry(value.placements) ?? value.placement;
    const effectiveTone = topmostVisibleEntry(value.tones) ?? value.tone;
    const effectiveImage = topmostVisibleEntry(value.images) ?? value.image;

    const listPixel =
      value.fills?.some((paint) => paint.basis === 'pixel') === true ||
      value.strokes?.some((paint) => paint.basis === 'pixel') === true;
    const needsImage = value.fill.basis === 'pixel' || value.stroke.basis === 'pixel' || listPixel;
    if (needsImage && effectiveImage === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: effectiveImage === undefined && value.images !== undefined ? ['images'] : ['image'],
        message: 'fill or stroke basis "pixel" requires designs.image'
      });
    }
    if (effectivePlacement !== undefined && effectiveImage === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['image'],
        message: 'placement requires designs.image'
      });
    }
    if (effectiveTone !== undefined && effectiveImage === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['image'],
        message: 'tone requires designs.image'
      });
    }
    if (effectivePlacement?.action === 'retry' && effectiveLayout.style !== 'random') {
      ctx.addIssue({
        code: 'custom',
        path: value.placements !== undefined ? ['placements'] : ['placement', 'action'],
        message: 'placement action "retry" requires layout "random"'
      });
    }
    if (value.fills !== undefined && value.fill.basis !== 'none') {
      ctx.addIssue({
        code: 'custom',
        path: ['fills'],
        message: 'designs.fills replaces designs.fill; set fill to {basis:"none"}'
      });
    }
    if (value.strokes !== undefined && value.stroke.basis !== 'none') {
      ctx.addIssue({
        code: 'custom',
        path: ['strokes'],
        message: 'designs.strokes replaces designs.stroke; set stroke to {basis:"none"}'
      });
    }
    checkListIds(value.fills, 'fills', ctx, 'paint');
    checkListIds(value.strokes, 'strokes', ctx, 'paint');
    checkListIds(value.layouts, 'layouts', ctx);
    checkListIds(value.sizes, 'sizes', ctx);
    checkListIds(value.palettes, 'palettes', ctx);
    checkListIds(value.rotates, 'rotates', ctx);
    checkListIds(value.lines, 'lines', ctx);
    checkListIds(value.tones, 'tones', ctx);
    checkListIds(value.placements, 'placements', ctx);
    checkListIds(value.images, 'images', ctx);
    if (value.fields !== undefined) {
      const targets = value.fields.map((field) => field.target);
      if (new Set(targets).size !== targets.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['fields'],
          message: 'field targets must be unique'
        });
      }
    }
    const fixedRotation =
      effectiveRotate.basis === 'defined' && (effectiveRotate.value === 0 || effectiveRotate.value === 'N');
    if (
      (effectiveLayout.style === 'tessellate' || effectiveLayout.style === 'sierpinski') &&
      !fixedRotation
    ) {
      ctx.addIssue({
        code: 'custom',
        path: value.rotates !== undefined ? ['rotates'] : ['rotate'],
        message: `layout "${effectiveLayout.style}" fixes rotation; omit rotate or use {basis:"defined", value:0} or {basis:"defined", value:"N"}`
      });
    }
  });

export const layerBlend = z.enum(['normal', 'multiply', 'screen']);

export const layoutFrame = z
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

const percent = z.number().min(0).max(100);
const radius = percent.positive();
const center = { x: percent, y: percent };
const invert = z.boolean().optional();
const region = z
  .discriminatedUnion('shape', [
    z.strictObject({ shape: z.literal('inset'), margin: percent.lt(50), invert }),
    z.strictObject({ shape: z.literal('circle'), ...center, radius, invert }),
    z.strictObject({ shape: z.literal('ellipse'), ...center, rx: radius, ry: radius, invert }),
    z.strictObject({
      shape: z.literal('polygon'),
      points: z
        .array(z.tuple([percent, percent]))
        .min(3)
        .max(256),
      invert
    }),
    z.strictObject({
      shape: z.literal('band'),
      axis: z.enum(['x', 'y']),
      start: percent,
      end: percent,
      invert
    })
  ])
  .refine((r) => r.shape !== 'band' || r.start < r.end, 'Band start must be less than end')
  .describe(
    'Layer clip in canvas percentages. Circle radius uses the shorter side. Polygon points are [x,y]. Invert to keep the outside. Engine 2.17.0+.'
  );

export const layer = z.strictObject({
  name: z.string().min(1).optional(),
  opacity: z.number().finite().min(0).max(1).optional(),
  blend: layerBlend.optional(),
  frame: layoutFrame.optional(),
  region: region.optional(),
  transform: layerTransform.optional(),
  designs
});
