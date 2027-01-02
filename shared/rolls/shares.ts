import { z } from 'zod';
import type { RollHttpResult } from './feed.js';

/** Opt-in public share links for rolls (PAT-94). Unlisted: no gallery, no account, just the slug. */

export const SHARES_PATH = '/shares';
/** 16 random bytes in base64url (22 chars). Accept a wider range so a future slug length still reads. */
const shareSlugPattern = /^[A-Za-z0-9_-]{16,64}$/;

export function isShareSlug(value: string): boolean {
  return shareSlugPattern.test(value);
}

export function sharePath(slug: string): string {
  return `/s/${slug}`;
}

/** The full link people copy. Takes the origin so the server render and the browser agree. */
export function absoluteShareUrl(slug: string, origin: string): string {
  return new URL(sharePath(slug), origin).href;
}

export function shareImagePath(slug: string): string {
  return `${sharePath(slug)}/image.png`;
}

/** One live link as the signed-in list and the roll detail panel show it. */
export interface ShareListItem {
  slug: string;
  rollId: string;
  recipe: string;
  revision: number;
  seed: string;
  includeRecipe: boolean;
  createdAt: string;
  updatedAt: string;
  pngWidth: number;
  canvasWidth: number;
  canvasHeight: number;
}

/** What the signed-out page may show. Seed and recipe JSON stay null unless the publisher opted in. */
export interface PublicShare {
  offerSlug: string | null;
  slug: string;
  recipe: string;
  includeRecipe: boolean;
  seed: string | null;
  recipeJson: unknown | null;
  pngWidth: number;
  canvasWidth: number;
  canvasHeight: number;
  imagePath: string;
}

export class ShareInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ShareInputError';
  }
}

const publishInput = z.object({
  includeRecipe: z.boolean().optional()
});

/** Parse the publish/update body. An absent body means "image only". */
export function parseSharePublish(value: unknown): { includeRecipe: boolean } {
  if (value === null || value === undefined) return { includeRecipe: false };
  const parsed = publishInput.safeParse(value);
  if (!parsed.success) throw new ShareInputError('Expected JSON { includeRecipe?: boolean }.');
  return { includeRecipe: parsed.data.includeRecipe ?? false };
}

/** Server entry points the share routes call. Validation happens here, not in the page. */
export interface SharesApi {
  list(): ShareListItem[];
  findForRoll(rollId: string): ShareListItem | null;
  publishJson(rollId: string, body: unknown): RollHttpResult;
  revokeJson(rollId: string): RollHttpResult;
  publicShare(slug: string): PublicShare | null;
  publicPng(slug: string): Promise<RollHttpResult>;
}
