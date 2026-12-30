import { batchSpecSchema, runBatch } from '@canvas-sketch-vibe/triangle-core/batch';
import { z } from 'zod';
import type { RegisterTools } from '../server-helpers.js';

function compact(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value) }] };
}

export const registerBatch: RegisterTools = (server, { db, publicBaseUrl, batchRetryAfter }) => {
  const reviewUrl = (id: string) => `${publicBaseUrl}/batches/${id}`;
  server.registerTool(
    'run_batch',
    {
      description:
        'Render and store variations in one call. Never loop roll for a batch. Review the results at reviewUrl. Returns a summary without images.',
      inputSchema: batchSpecSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    async (spec, ctx) => {
      const retryAfter = await batchRetryAfter?.();
      if (retryAfter) {
        const error = { status: 429, error: 'too_many_requests', retryAfter };
        return { ...compact(error), isError: true, structuredContent: error };
      }
      const summary = await runBatch(db(), spec, { source: 'mcp', signal: ctx.mcpReq.signal });
      return compact({ ...summary, reviewUrl: reviewUrl(summary.batchId) });
    }
  );
};
export const registerListBatches: RegisterTools = (server, { db, publicBaseUrl }) => {
  const reviewUrl = (id: string) => `${publicBaseUrl}/batches/${id}`;
  server.registerTool(
    'list_batches',
    {
      description: 'List recent batches with review counts and URLs, newest first, without images.',
      inputSchema: z.object({ limit: z.number().int().min(1).max(20).default(10) }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
    },
    ({ limit }) =>
      compact(
        db()
          .listBatches()
          .slice(0, limit)
          .map(({ id, name, counts }) => ({ batchId: id, name, ...counts, reviewUrl: reviewUrl(id) }))
      )
  );
};
