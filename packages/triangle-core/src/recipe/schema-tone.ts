import { z } from 'zod';
import { pixelCondition } from './schema-pixel-condition.js';

const toneTarget = z.enum(['fill', 'stroke']);

export const toneDesign = z
  .strictObject({
    when: pixelCondition,
    targets: z.array(toneTarget).min(1).default(['fill']),
    mode: z.enum(['shift', 'proportional']).default('shift'),
    amount: z.number()
  })
  .superRefine((tone, ctx) => {
    if (new Set(tone.targets).size !== tone.targets.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['targets'],
        message: 'targets must be unique'
      });
    }
    if (!Number.isFinite(tone.amount) || tone.amount < -1 || tone.amount > 1 || tone.amount === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'amount must be a finite non-zero number between -1 and 1'
      });
    }
  })
  .describe(
    'Pixel-conditional lightness shift on fill and/or stroke (engine 2.3.0). when reuses the placement PixelCondition, sampled at the triangle centre after colours resolve and after placement. mode shift adds amount to OKLCH L; proportional adds amount·Lp where Lp is the sampled pixel OKLCH L. amount is finite, non-zero, -1..1. targets defaults to ["fill"]. null colours stay null. No RNG. Requires designs.image. Engines before 2.3.0 reject tone.'
  );
