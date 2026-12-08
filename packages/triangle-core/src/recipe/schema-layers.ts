import { z } from 'zod';
import { fieldDesign } from './schema-fields.js';
import { imageDesign } from './schema-image.js';
import { layoutDesign, sizeDesign, templateDesign } from './schema-layout.js';
import { placementDesign } from './schema-placement.js';
import { hexColor } from './schema-primitives.js';
import { colorDesign, fillDesign, lineDesign, rotateDesign } from './schema-style.js';
import { toneDesign } from './schema-tone.js';

export const designs = z
  .strictObject({
    template: templateDesign.default({ shape: 'triangle' }),
    layout: layoutDesign,
    size: sizeDesign,
    palette: z.array(hexColor).min(1),
    fill: fillDesign,
    stroke: colorDesign.default({ basis: 'none' }),
    line: lineDesign.default({ width: 1, format: 'pixel', basis: 'size' }),
    rotate: rotateDesign.default({ basis: 'defined', value: 0 }),
    image: imageDesign.optional(),
    placement: placementDesign.optional(),
    tone: toneDesign.optional(),
    fields: z.array(fieldDesign).min(1).max(8).optional()
  })
  .superRefine((value, ctx) => {
    const needsImage = value.fill.basis === 'pixel' || value.stroke.basis === 'pixel';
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
  designs
});
