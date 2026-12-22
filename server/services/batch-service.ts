import { encodeRollCursor, type RecipeStore, StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import { ZodError } from 'zod';
import {
  type BatchCounts,
  type BatchRoll,
  batchPage,
  batchTriage,
  rollTriage,
  thumbnailWidth
} from '../../shared/rolls/batches.js';
import { pngToWebp } from '../export/raster.js';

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
export function createBatches(store: RecipeStore) {
  const cache = caches.get(store) ?? new Map<string, Uint8Array>();
  caches.set(store, cache);
  function detail(id: string) {
    const batch = store.listBatches({ id })[0];
    if (!batch) throw new StoreError('Unknown batch');
    return batch;
  }
  return {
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
