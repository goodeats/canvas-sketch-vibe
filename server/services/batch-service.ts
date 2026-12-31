import { randomUUID } from 'node:crypto';
import { runBatch } from '@canvas-sketch-vibe/triangle-core/batch';
import { encodeRollCursor, type RecipeStore, StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import { draftRecipe, tweakRecipe } from '@canvas-sketch-vibe/triangle-mcp';
import { ZodError, z } from 'zod';
import {
  type BatchCounts,
  type BatchRoll,
  batchPage,
  batchTriage,
  rollTriage,
  thumbnailWidth
} from '../../shared/rolls/batches.js';
import { pngToWebp } from '../export/raster.js';
import type { AppStore } from '../persistence/index.js';

const dimensions = { square: [1080, 1080], portrait: [1080, 1350], landscape: [1440, 1080] } as const;
const batchPrompt = z
  .strictObject({
    prompt: z.string().trim().max(4000).default(''),
    count: z.union([z.literal(6), z.literal(12), z.literal(24)]),
    aspect: z.enum(['square', 'portrait', 'landscape']),
    variation: z.enum(['seeds', 'angle']),
    rollId: z.string().trim().min(1).max(128).optional()
  })
  .refine(({ prompt, rollId, variation }) => prompt || (rollId && variation === 'seeds'), {
    message: 'Enter a prompt or choose a roll for seed variations.'
  });

async function respond(run: () => unknown) {
  try {
    const value = await run();
    return value instanceof Response ? value : Response.json(value);
  } catch (error) {
    if (error instanceof ZodError)
      return Response.json({ message: error.issues[0].message }, { status: 400 });
    if (error instanceof StoreError)
      return Response.json(
        { message: error.message },
        { status: error.message === 'invalid rolls cursor' ? 400 : error.status }
      );
    throw error;
  }
}

const caches = new WeakMap<RecipeStore, Map<string, Uint8Array>>();
export function createBatches(store: AppStore, ownerDemo = false) {
  const cache = caches.get(store) ?? new Map<string, Uint8Array>();
  caches.set(store, cache);
  function detail(id: string) {
    const batch = store.listBatches({ id })[0];
    if (!batch) throw new StoreError('Unknown batch');
    return batch;
  }
  return {
    aiAvailable: () =>
      Boolean(
        process.env.DEEPSEEK_API_KEY?.trim() ||
          ((ownerDemo || process.env.HF_ROUTING_ENABLED === 'true') && process.env.HF_TOKEN?.trim())
      ),
    recent: () => store.listRollFeed({ limit: 12 }).rolls.map(({ id, recipe }) => ({ id, recipe })),
    create: (body: unknown, signal: AbortSignal) =>
      respond(async () => {
        const { prompt, count, aspect, variation, rollId } = batchPrompt.parse(body);
        const angle = variation === 'angle';
        let base;
        if (rollId && !prompt) {
          const { roll } = store.getRollPng(rollId);
          base = `${roll.recipe}@${roll.revision}`;
        } else {
          const [width, height] = dimensions[aspect];
          const { structuredContent: data } = rollId
            ? await tweakRecipe({ instruction: prompt, rollId }, () => store, signal, { ownerDemo })
            : await draftRecipe({ prompt, width, height }, undefined, signal, { ownerDemo });
          if ('error' in data) {
            const code = data.error.code;
            if (code === 'rate_limited')
              return Response.json({ message: data.error.message }, { status: 429 });
            const message =
              code === 'unconfigured'
                ? 'AI is unavailable. Choose a roll and leave the description blank to vary the seeds.'
                : code === 'reference_error'
                  ? 'This roll is unavailable. Choose another roll.'
                  : 'The inference provider could not prepare a recipe. Try again or simplify your prompt.';
            return Response.json({ message }, { status: code === 'reference_error' ? 404 : 503 });
          }
          base = data.recipe;
          const layer = base.layers[0];
          if (angle) layer.transform = { ...layer.transform, rotate: layer.transform?.rotate ?? 0 };
        }
        const seed = randomUUID();
        const batch = await runBatch(
          store,
          {
            name: prompt.slice(0, 80) || `Seed variations · ${rollId?.slice(0, 8)}`,
            base,
            mode: 'grid',
            max: count,
            seeds: { mode: angle ? 'fixed' : 'perVariant', seed },
            overrides: Array.from(
              { length: count },
              (_, i): Record<string, number> =>
                angle ? { 'layers.0.transform.rotate': (i * 180) / count } : {}
            )
          },
          { signal, source: 'web' }
        );
        if (batch.skipped)
          return Response.json(
            {
              message: `Saved ${batch.count} of ${count} rolls. Try a simpler prompt.`,
              batchId: batch.batchId
            },
            { status: 422 }
          );
        return { batchId: batch.batchId };
      }),
    list: (query: URLSearchParams) =>
      respond(() => {
        const { limit, cursor } = batchPage.parse(Object.fromEntries(query));
        const rows = store.listBatches({ cursor, limit: limit + 1 });
        const batches = rows.slice(0, limit);
        const last = batches.at(-1);
        return {
          batches,
          nextCursor: rows.length > limit && last ? encodeRollCursor(last.createdAt, last.id) : null
        };
      }),
    detail: (id: string) => respond(() => detail(id)),
    rolls: (id: string, query: URLSearchParams) =>
      respond(() => {
        store.getBatch(id);
        const { limit, cursor, triage } = batchPage.parse(Object.fromEntries(query));
        const page = store.listBatchRolls(id, {
          limit,
          cursor,
          triage: triage === 'all' ? undefined : triage
        });
        return {
          nextCursor: page.nextCursor,
          rolls: page.rolls.map(
            ({ id, seed, triageStatus, starred, paramDiff, canvasWidth, canvasHeight }): BatchRoll => ({
              id,
              seed,
              triageStatus,
              starred,
              paramDiff,
              canvasWidth,
              canvasHeight
            })
          )
        };
      }),
    triageRoll: (id: string, input: unknown) =>
      respond(() => {
        const { status } = rollTriage.parse(input);
        store.setTriageStatus(id, status);
        return { id, triageStatus: status };
      }),
    triageBatch: (id: string, input: unknown) =>
      respond((): BatchCounts => {
        store.getBatch(id);
        const body = batchTriage.parse(input);
        switch (body.action) {
          case 'set':
            store.setTriageStatusMany(body.rollIds, body.status, id, body.starred);
            break;
          case 'reject-unreviewed':
            store.rejectUnreviewedInBatch(id);
            break;
          case 'keep-starred-reject-rest':
            store.keepStarredRejectRestInBatch(id);
            break;
        }
        return detail(id).counts;
      }),
    thumbnail: (id: string, request: Request) =>
      respond(async () => {
        const width = thumbnailWidth.parse(new URL(request.url).searchParams.getAll('w'));
        const key = `${encodeURIComponent(id)}-${width}`;
        let bytes = cache.get(key);
        if (!bytes) {
          bytes = await pngToWebp(store.getRollPng(id).png, { width, quality: 20 });
        }
        cache.delete(key);
        cache.set(key, bytes);
        if (cache.size > 512) cache.delete(cache.keys().next().value as string);
        const headers = {
          'Content-Type': 'image/webp',
          'Cache-Control': 'private, max-age=31536000, immutable',
          ETag: `"${key}"`
        };
        if (request.headers.get('if-none-match') === headers.ETag)
          return new Response(null, { status: 304, headers });
        return new Response(new Uint8Array(bytes), { headers });
      })
  };
}
