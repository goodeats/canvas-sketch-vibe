import type { LabOpen } from './lab.js';

/** Query contract for the hosted rolls feed. Shared by the page, the API, and tests. */

export const ROLL_FEED_DEFAULT_LIMIT = 24;
export const ROLL_FEED_MAX_LIMIT = 60;
export const EXPORT_WIDTH_MIN = 64;
export const EXPORT_WIDTH_MAX = 4096;

export const ROLLS_PATH = '/rolls';
export const STARRED_ROLLS_PATH = '/rolls/starred';

export interface RollFilters {
  /** The Starred route, not a query param. */
  starred: boolean;
  recipe: string;
  engine: string;
  q: string;
  cursor: string;
  /** Cursor of the page this one was opened from, so Back can return one step. */
  prev: string;
  limit: number | null;
}

export interface RollFeedItem {
  id: string;
  recipe: string;
  revision: number;
  seed: string;
  engineVersion: string;
  itemCount: number;
  starred: boolean;
  pngWidth: number;
  canvasWidth: number;
  canvasHeight: number;
  createdAt: string;
  /** Null when this roll starts a thread. */
  parentRollId: string | null;
}

export interface StoredRecipeOption {
  id: string;
  name: string;
  revision: number;
  updatedAt: string;
}

/**
 * Raw print-export query values from `/api/rolls/:id.png` / `.svg`. `size` is a
 * print preset id; `dpi`, `bleed`, and `crop` are validated by the print module.
 */
export interface PrintExportQuery {
  size: string | null;
  dpi: string | null;
  bleed: string | null;
  crop: string | null;
}

export interface RollFeedPage {
  rolls: RollFeedItem[];
  nextCursor: string | null;
  filters: RollFilters;
  recipes: StoredRecipeOption[];
  engines: string[];
  refreshedAt: string;
  error: string | null;
}

export class RollFeedInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RollFeedInputError';
  }
}

/** True when a feed URL (path or full URL) points at the Starred route. */
export function isStarredFeedHref(href: string): boolean {
  try {
    return new URL(href, 'http://localhost').pathname === STARRED_ROLLS_PATH;
  } catch {
    return false;
  }
}

export function parseRollFilters(url: URL): RollFilters {
  const limitRaw = url.searchParams.get('limit');
  let limit: number | null = null;
  if (limitRaw !== null && limitRaw !== '') {
    const parsed = Number(limitRaw);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= ROLL_FEED_MAX_LIMIT) limit = parsed;
  }
  return {
    starred: isStarredFeedHref(url.pathname) || url.searchParams.get('starred') === 'true',
    recipe: url.searchParams.get('recipe')?.trim() ?? '',
    engine: url.searchParams.get('engine')?.trim() ?? '',
    q: url.searchParams.get('q')?.trim() ?? '',
    cursor: url.searchParams.get('cursor')?.trim() ?? '',
    prev: url.searchParams.get('prev')?.trim() ?? '',
    limit
  };
}

/** Same-origin feed URL. The Starred channel is the path, so it never adds a channel param. */
export function rollFeedHref(filters: Partial<RollFilters>, pathname?: string): string {
  const params = new URLSearchParams();
  if (filters.recipe) params.set('recipe', filters.recipe);
  if (filters.engine) params.set('engine', filters.engine);
  if (filters.q) params.set('q', filters.q);
  if (filters.cursor) params.set('cursor', filters.cursor);
  if (filters.prev) params.set('prev', filters.prev);
  if (filters.limit) params.set('limit', String(filters.limit));
  const path = filters.starred ? STARRED_ROLLS_PATH : (pathname ?? ROLLS_PATH);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

/** Old bookmarks and links used `?view=starred`; send them to the real route. */
export function starredFeedRedirect(url: URL): string | null {
  if (url.searchParams.get('view') !== 'starred') return null;
  const params = new URLSearchParams(url.searchParams);
  params.delete('view');
  const query = params.toString();
  return query ? `${STARRED_ROLLS_PATH}?${query}` : STARRED_ROLLS_PATH;
}

/** Detail links may only send the reader back to a rolls URL. */
export function rollsReturnPath(value: string | null): string {
  if (!value?.startsWith('/rolls') || value.startsWith('//') || value.includes('://')) return '/rolls';
  return value;
}

export function parseExportWidth(value: string | null): number | undefined {
  if (value === null || value.trim() === '') return undefined;
  const width = Number(value);
  if (!Number.isInteger(width) || width < EXPORT_WIDTH_MIN || width > EXPORT_WIDTH_MAX) {
    throw new RollFeedInputError(`width must be an integer from ${EXPORT_WIDTH_MIN} to ${EXPORT_WIDTH_MAX}.`);
  }
  return width;
}

export type RollHttpResult =
  | { kind: 'json'; status: number; body: unknown; allow?: string }
  | { kind: 'file'; body: Uint8Array | string; contentType: string; filename: string };

export interface RollFeedApi {
  /** This build's engine SemVer. Re-roll can pin a child to it without rewriting the parent. */
  currentEngine: string;
  list(url: URL): RollFeedPage;
  find(rollId: string): RollFeedItem | null;
  listJson(url: URL): RollHttpResult;
  getJson(rollId: string): RollHttpResult;
  thread(rollId: string): RollHttpResult;
  reroll(rollId: string, body: unknown): RollHttpResult;
  openLab(url: URL): LabOpen;
  createJson(body: unknown): RollHttpResult;
  recipesJson(): RollHttpResult;
  starJson(rollId: string, body: unknown): RollHttpResult;
  png(rollId: string, width: string | null, print?: PrintExportQuery | null): RollHttpResult;
  svg(rollId: string, width: string | null, print?: PrintExportQuery | null): RollHttpResult;
}

export function rollDownloadName(
  recipe: string,
  seed: string,
  extension: 'png' | 'svg',
  suffix?: string
): string {
  const safe = (value: string) => value.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'roll';
  const extra = suffix ? `-${safe(suffix)}` : '';
  return `${safe(recipe)}-${safe(seed)}${extra}.${extension}`;
}
