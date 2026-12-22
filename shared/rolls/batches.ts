import { z } from 'zod';

export const BATCHES_PATH = '/batches';
const status = z.enum(['unreviewed', 'kept', 'rejected']);
export type TriageStatus = z.infer<typeof status>;
export type BatchCounts = { total: number; unreviewed: number; kept: number; rejected: number };
export type BatchRoll = {
  id: string;
  seed: string;
  triageStatus: TriageStatus | null;
  starred: boolean;
  paramDiff: { path: string; value: unknown; base: unknown }[] | null;
  canvasWidth: number | null;
  canvasHeight: number | null;
};
export const rollTriage = z.object({ status: status.nullable() }).strict();
export const batchTriage = z.discriminatedUnion('action', [
  z.object({ action: z.literal('reject-unreviewed') }).strict(),
  z.object({ action: z.literal('keep-starred-reject-rest') }).strict(),
  z
    .object({
      action: z.literal('set'),
      rollIds: z.array(z.string().min(1)).min(1).max(500),
      starred: z.boolean().optional(),
      status
    })
    .strict()
]);
export const batchPage = z.object({
  limit: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().max(500))
    .default(50),
  cursor: z.string().min(1).optional(),
  triage: z.union([status, z.literal('all')]).default('all')
});
export const thumbnailWidth = z
  .array(z.enum(['160', '240', '320', '480']))
  .max(1)
  .transform((values) => Number(values[0] ?? 320));
export type BatchDetail = {
  id: string;
  name: string;
  notes: string;
  baseRecipeId: string | null;
  baseRevision: number | null;
  spec: unknown;
  source: string;
  agent: string | null;
  createdAt: string;
  counts: BatchCounts;
};
export type BatchListPage = { batches: BatchDetail[]; nextCursor: string | null };
export type BatchRollPage = { rolls: BatchRoll[]; nextCursor: string | null };
