import { z } from 'zod';
import { pixelCondition } from './schema-pixel-condition.js';

const placementSample = z
  .enum(['centroid', 'vertices', 'all'])
  .describe(
    'Which points of the equilateral triangle must stay outside the avoided pixels (engine 2.4.0). centroid (default when omitted) samples the centre only. vertices samples the three corners. all samples the centre and the three corners. A triangle matches when any sampled point matches when. Engines before 2.4.0 reject sample.'
  );

export const placementDesign = z
  .strictObject({
    when: pixelCondition,
    action: z.enum(['skip', 'retry']),
    maxAttempts: z.int().min(1).max(16).optional(),
    sample: placementSample.optional()
  })
  .superRefine((placement, ctx) => {
    if (placement.maxAttempts !== undefined && placement.action !== 'retry') {
      ctx.addIssue({
        code: 'custom',
        path: ['maxAttempts'],
        message: 'maxAttempts is only valid with action "retry"'
      });
    }
  })
  .describe(
    'Where triangles may land, from designs.image (engine 2.1.0). when describes the pixels to avoid (retry or skip while it matches); invert: true flips it. Sampled over the full canvas with the image fit. Default sample is the triangle centre; engine 2.4.0 adds sample "vertices" or "all" so the whole triangle must sit outside the avoided pixels. skip drops a match. retry draws a new position inside the layer frame from seed:layerN:placement, up to maxAttempts (default 4, only with retry, 1..16), and skips the triangle if every attempt matches. Subjects that cover about half the frame often need maxAttempts 8–16. Other random draws still happen. Requires designs.image. retry requires layout "random". Engines before 2.1.0 reject placement; engines before 2.4.0 reject sample.'
  );
