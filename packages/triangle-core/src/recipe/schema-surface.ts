import { z } from 'zod';

const unit = z.number().min(0).max(1);
export const surface = z
  .array(
    z.discriminatedUnion('type', [
      z.strictObject({
        type: z.literal('grain'),
        amount: unit.default(0.12),
        size: z.number().min(1).max(20000).default(1),
        seed: z.union([z.string().min(1), z.int()]).default('auto'),
        blend: z.enum(['overlay', 'normal', 'multiply', 'screen']).default('overlay')
      }),
      z.strictObject({
        type: z.literal('dither'),
        method: z.literal('bayer8').default('bayer8'),
        palette: z.literal('recipe').default('recipe')
      }),
      z.strictObject({
        type: z.literal('ribbed'),
        ribWidth: z.number().min(1).max(20000).default(14),
        strength: z.number().min(0).max(20000).default(6),
        wave: unit.default(0.3)
      })
    ])
  )
  .min(1)
  .max(8);
