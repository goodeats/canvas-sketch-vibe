import { z } from 'zod';

const value = z.union([z.string(), z.number(), z.boolean()]);
const positive = z.number().int().positive();
const text = z.string().min(1);
const path = z.string().trim().min(1);
const axis = z.union([
  z.strictObject({ path, values: z.array(value).min(1) }),
  z.strictObject({ path, range: z.strictObject({ from: z.number(), to: z.number(), steps: positive }) })
]);

export const batchSpecSchema = z
  .strictObject({
    name: text,
    notes: z.string().optional(),
    base: z.union([text, z.record(z.string(), z.unknown())]),
    axes: z.array(axis).default([]),
    mode: z.enum(['grid', 'zip', 'random']),
    seeds: z.discriminatedUnion('mode', [
      z.strictObject({ mode: z.literal('fixed'), seed: text }),
      z.strictObject({ mode: z.literal('perVariant'), seed: text.optional() }),
      z.strictObject({ mode: z.literal('list'), values: z.array(text).min(1) })
    ]),
    overrides: z.array(z.record(path, value)).default([]),
    max: positive.max(1000).default(200),
    randomSample: z.strictObject({ count: positive, seed: text }).optional()
  })
  .refine(
    (s) => (s.mode === 'random') === Boolean(s.randomSample),
    'randomSample is required exclusively in random mode'
  )
  .refine(
    (s) => s.axes.length > 0 || (s.mode !== 'random' && s.overrides.length > 0),
    'provide axes or explicit overrides'
  )
  .refine((s) => new Set(s.axes.map((a) => a.path)).size === s.axes.length, 'duplicate axis path');

export type BatchSpec = z.input<typeof batchSpecSchema>;
export function parseBatchSpec(input: unknown) {
  return batchSpecSchema.parse(input);
}
