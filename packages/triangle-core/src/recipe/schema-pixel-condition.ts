import { z } from 'zod';
import { hexColor } from './schema-primitives.js';

const pixelChannel = z.enum(['luminance', 'hsl-h', 'hsl-s', 'hsl-l', 'oklch-l', 'oklch-c', 'oklch-h']);

const channelBounds: Record<z.infer<typeof pixelChannel>, { min: number; max: number; hue: boolean }> = {
  luminance: { min: 0, max: 1, hue: false },
  'hsl-h': { min: 0, max: 360, hue: true },
  'hsl-s': { min: 0, max: 1, hue: false },
  'hsl-l': { min: 0, max: 1, hue: false },
  'oklch-l': { min: 0, max: 1, hue: false },
  'oklch-c': { min: 0, max: 0.5, hue: false },
  'oklch-h': { min: 0, max: 360, hue: true }
};

const colorMatch = z.strictObject({
  type: z.literal('color'),
  color: hexColor,
  tolerance: z.number().finite().min(0).max(1)
});

const channelMatch = z
  .strictObject({
    type: z.literal('channel'),
    channel: pixelChannel,
    min: z.number().finite(),
    max: z.number().finite()
  })
  .superRefine((value, ctx) => {
    const bounds = channelBounds[value.channel];
    if (value.min < bounds.min || value.min > bounds.max) {
      ctx.addIssue({
        code: 'custom',
        path: ['min'],
        message: `${value.channel} min must be between ${bounds.min} and ${bounds.max}`
      });
    }
    if (value.max < bounds.min || value.max > bounds.max) {
      ctx.addIssue({
        code: 'custom',
        path: ['max'],
        message: `${value.channel} max must be between ${bounds.min} and ${bounds.max}`
      });
    }
    if (!bounds.hue && value.min > value.max) {
      ctx.addIssue({
        code: 'custom',
        path: ['max'],
        message: 'max must be >= min'
      });
    }
  });

const pixelAlpha = z
  .strictObject({
    min: z.int().min(0).max(255),
    max: z
      .int({ error: (issue) => (issue.input === undefined ? 'max is required' : undefined) })
      .min(0)
      .max(255)
  })
  .refine((alpha) => alpha.max >= alpha.min, { path: ['max'], message: 'max must be >= min' });

/**
 * Shared pixel-condition grammar (PAT-116). PAT-117 reuses this schema verbatim.
 * At least one of `match` or `alpha` is required. `invert` defaults to false.
 */
export const pixelCondition = z
  .strictObject({
    match: z.discriminatedUnion('type', [colorMatch, channelMatch]).optional(),
    alpha: pixelAlpha.optional(),
    invert: z
      .boolean()
      .default(false)
      .describe(
        'Default false. The condition describes the pixels to avoid; invert: true flips it, so the triangle matches the described pixels instead.'
      )
  })
  .superRefine((value, ctx) => {
    if (value.match === undefined && value.alpha === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'condition requires match or alpha'
      });
    }
  })
  .describe(
    'Pixel condition (engine 2.1.0). The condition describes the pixels to avoid: the engine skips or retries a triangle while it matches. match is a #rrggbb color within OKLab ΔE tolerance 0..1, or a channel range. Channels: luminance, hsl-h, hsl-s, hsl-l, oklch-l, oklch-c, oklch-h. Hue channels (hsl-h, oklch-h) wrap when min > max (330..30); 0 and 360 are the same hue. alpha is an inclusive 0..255 range. Omitted alpha rejects pixels with alpha < 128. invert: true flips it, so the triangle matches the described pixels instead (default false). Engines before 2.4.0: a contain sample outside the image is no-sample and never matches. Engine 2.4.0+: outside the image is transparent (alpha 0).'
  );

export type PixelCondition = z.output<typeof pixelCondition>;
