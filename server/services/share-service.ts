import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import sharp from 'sharp';
import type { RollHttpResult } from '../../shared/rolls/feed.js';
import { rollDownloadName } from '../../shared/rolls/feed.js';
import {
  type PublicShare,
  parseSharePublish,
  ShareInputError,
  type ShareListItem,
  type SharesApi,
  shareImagePath
} from '../../shared/rolls/shares.js';
import { getErrorMessage, getErrorStatus } from '../errors.js';
import type { AppStore, RollShareDetail } from '../persistence/index.js';
import { publicOffers } from './landing-service.js';
import { buildStoredRollExport } from './roll-feed-service.js';

function toListItem(row: RollShareDetail): ShareListItem {
  return {
    slug: row.slug,
    rollId: row.rollId,
    recipe: row.recipe,
    revision: row.revision,
    seed: row.seed,
    includeRecipe: row.includeRecipe,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    pngWidth: row.pngWidth,
    canvasWidth: row.canvasWidth ?? row.pngWidth,
    canvasHeight: row.canvasHeight ?? row.pngWidth
  };
}

function parsedRecipe(row: RollShareDetail): unknown {
  try {
    const recipe = JSON.parse(row.recipeJson);
    if (recipe?.style) {
      delete recipe.surface;
      delete recipe.style;
    }
    return recipe;
  } catch {
    return null;
  }
}

function publicWidth(row: RollShareDetail) {
  const width = row.canvasWidth ?? row.pngWidth;
  return Math.max(row.pngWidth, Math.floor((1440 * width) / Math.max(width, row.canvasHeight ?? width)));
}

function toPublic(store: AppStore, row: RollShareDetail): PublicShare {
  return {
    slug: row.slug,
    offerSlug: publicOffers(store, row.rollId)[0]?.slug ?? null,
    recipe: /^[a-z0-9]+(?:[-_][a-z0-9]+)+$/.test(row.recipe)
      ? row.recipe
          .split(/[-_]/)
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(' ')
      : row.recipe,
    includeRecipe: row.includeRecipe,
    seed: row.includeRecipe ? row.seed : null,
    recipeJson: row.includeRecipe ? parsedRecipe(row) : null,
    pngWidth: publicWidth(row),
    canvasWidth: row.canvasWidth ?? row.pngWidth,
    canvasHeight: row.canvasHeight ?? row.pngWidth,
    imagePath: shareImagePath(row.slug)
  };
}

/** Map a share failure to the same `{ message }` JSON shape the rolls API uses. */
export function shareFailure(error: unknown, fallback: string): RollHttpResult {
  if (error instanceof ShareInputError)
    return { kind: 'json', status: 400, body: { message: error.message } };
  if (error instanceof StoreError)
    return { kind: 'json', status: error.status, body: { message: error.message } };
  return {
    kind: 'json',
    status: getErrorStatus(error),
    body: { message: getErrorMessage(error, fallback) }
  };
}

/** Publish, revoke, and read opt-in share links. The roll row is never written. */
export function createShares(store: AppStore): SharesApi {
  return {
    list() {
      return store.shares.list().map(toListItem);
    },

    findForRoll(rollId) {
      const row = store.shares.findForRoll(rollId);
      return row ? toListItem(row) : null;
    },

    publishJson(rollId, body) {
      try {
        const { includeRecipe } = parseSharePublish(body);
        return {
          kind: 'json',
          status: 200,
          body: { share: toListItem(store.shares.publish(rollId, includeRecipe)) }
        };
      } catch (error) {
        return shareFailure(error, 'Could not publish that roll.');
      }
    },

    revokeJson(rollId) {
      try {
        if (!store.shares.revoke(rollId)) {
          return { kind: 'json', status: 404, body: { message: 'That roll is not published.' } };
        }
        return { kind: 'json', status: 200, body: { revoked: true } };
      } catch (error) {
        return shareFailure(error, 'Could not unpublish that roll.');
      }
    },

    publicShare(slug) {
      const row = store.shares.getBySlug(slug);
      return row ? toPublic(store, row) : null;
    },

    async publicPng(slug) {
      try {
        const row = store.shares.getBySlug(slug);
        if (!row) return { kind: 'json', status: 404, body: { message: 'Not found.' } };
        const width = publicWidth(row);
        // Stored files can already contain metadata. Re-encode those without carrying it forward.
        const png =
          width === row.pngWidth
            ? await sharp(store.getRollPng(row.rollId).png).png().toBuffer()
            : buildStoredRollExport(store, row.rollId, {
                format: 'png',
                width: String(width),
                includeMetadata: false
              }).pngBytes;
        if (!png) throw new Error('Missing PNG render');
        return {
          kind: 'file',
          body: new Uint8Array(png),
          contentType: 'image/png',
          // Never put the seed in a public filename unless the publisher opted it in.
          filename: rollDownloadName(row.recipe, row.includeRecipe ? row.seed : row.slug, 'png')
        };
      } catch (error) {
        return shareFailure(error, 'Could not load that image.');
      }
    }
  };
}
