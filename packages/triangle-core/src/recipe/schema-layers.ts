import { z } from 'zod';
import { fieldDesign } from './schema-fields.js';
import { imageDesign } from './schema-image.js';
import { layoutDesign, sizeDesign, templateDesign } from './schema-layout.js';
import { placementDesign } from './schema-placement.js';
import { hexColor, rotation } from './schema-primitives.js';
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

function checkPaintIds(
  paints: ReadonlyArray<{ id?: string }> | undefined,
  path: 'fills' | 'strokes',
  ctx: z.RefinementCtx
) {
  if (paints === undefined) return;
  const ids = paints.map((paint) => paint.id).filter((id): id is string => id !== undefined);
  if (ids.length !== 0 && ids.length !== paints.length) {
    ctx.addIssue({
      code: 'custom',
      path: [path],
      message: `${path} must set id on every paint or on none, so each stream key stays unambiguous`
    });
  }
  if (new Set(ids).size !== ids.length) {
    ctx.addIssue({
      code: 'custom',
      path: [path],
      message: `${path} paint ids must be unique`
    });
  }
}

export const designs = z
  .strictObject({
    template: templateDesign.default({ shape: 'triangle' }),
    layout: layoutDesign,
    size: sizeDesign,
    palette: z.array(hexColor).min(1),
    fill: fillDesign,
    stroke: colorDesign.default({ basis: 'none' }),
    fills: z
      .array(fillPaint)
      .min(1)
      .max(PAINT_LIST_LIMIT)
      .optional()
      .describe(
        'Stacked fills, bottom to top (engine 2.11.0). Index 0 is drawn first. Each paint may set opacity (0..1, default 1), hidden, and id. When set, designs.fill must be {basis:"none"}. Absent keeps the singular fill. Pins before 2.11.0 reject this field.'
      ),
    strokes: z
      .array(strokePaint)
      .min(1)
      .max(PAINT_LIST_LIMIT)
      .optional()
      .describe(
        'Stacked strokes, bottom to top (engine 2.11.0). Index 0 is drawn first, after every fill. Each paint may set opacity, hidden, id, and an optional line that overrides designs.line for that paint. When set, designs.stroke must be {basis:"none"}. Absent keeps the singular stroke. Pins before 2.11.0 reject this field.'
      ),
    line: lineDesign.default({ width: 1, format: 'pixel', basis: 'size' }),
    rotate: rotateDesign.default({ basis: 'defined', value: 0 }),
    image: imageDesign.optional(),
    placement: placementDesign.optional(),
    tone: toneDesign.optional(),
    fields: z.array(fieldDesign).min(1).max(8).optional()
  })
  .superRefine((value, ctx) => {
    const listPixel =
      value.fills?.some((paint) => paint.basis === 'pixel') === true ||
      value.strokes?.some((paint) => paint.basis === 'pixel') === true;
    const needsImage = value.fill.basis === 'pixel' || value.stroke.basis === 'pixel' || listPixel;
    if (needsImage && value.image === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['image'],
        message: 'fill or stroke basis "pixel" requires designs.image'
      });
    }
    if (value.placement !== undefined && value.image === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['image'],
        message: 'placement requires designs.image'
      });
    }
    if (value.tone !== undefined && value.image === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['image'],
        message: 'tone requires designs.image'
      });
    }
    if (value.placement?.action === 'retry' && value.layout.style !== 'random') {
      ctx.addIssue({
        code: 'custom',
        path: ['placement', 'action'],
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
    checkPaintIds(value.fills, 'fills', ctx);
    checkPaintIds(value.strokes, 'strokes', ctx);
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
      value.rotate.basis === 'defined' && (value.rotate.value === 0 || value.rotate.value === 'N');
    if (value.layout.style === 'tessellate' && !fixedRotation) {
      ctx.addIssue({
        code: 'custom',
        path: ['rotate'],
        message:
          'layout "tessellate" fixes rotation; omit rotate or use {basis:"defined", value:0} or {basis:"defined", value:"N"}'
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

export const layer = z.strictObject({
  name: z.string().min(1).optional(),
  opacity: z.number().finite().min(0).max(1).optional(),
  blend: layerBlend.optional(),
  frame: layoutFrame.optional(),
  transform: layerTransform.optional(),
  designs
});
