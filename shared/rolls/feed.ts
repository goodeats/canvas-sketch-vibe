import {
  EXPORT_WIDTH_MAX as CORE_EXPORT_WIDTH_MAX,
  EXPORT_WIDTH_MIN as CORE_EXPORT_WIDTH_MIN,
  ExportWidthError,
  parseExportPixelWidth
} from '@canvas-sketch-vibe/triangle-core';
import type { ExportFileExtension } from './export.js';
import type { LabOpen } from './lab.js';

/** Query contract for the hosted rolls feed. Shared by the page, the API, and tests. */
export {
  buildRollDownloadName,
  contentDispositionHeader,
  createExportMetadata,
  DEFAULT_EXPORT_SHEET_PRESET,
  EXPORT_BRAND_SLUG,
  EXPORT_FILENAME_MAX,
  EXPORT_PRESET_STORAGE_KEY,
  EXPORT_QUALITY_DEFAULT,
  type ExportFileExtension,
  type ExportMetadataPayload,
  type ExportScaleFactor,
  type ExportSheetPreset,
  embedSvgMetadata,
  exportPresetLabel,
  exportSidecarJson,
  parseBooleanQueryFlag,
  parseExportQuality,
  parseMetadataFlag,
  type RollDownloadNameInput,
  readStoredExportPreset,
  sanitizeExportToken,
  scaleExportWidth,
  wantsAttachmentDownload
} from './export.js';

export const ROLL_FEED_DEFAULT_LIMIT = 24;
export const ROLL_FEED_MAX_LIMIT = 60;
/** Shared with CLI and MCP via triangle-core `parseExportPixelWidth`. */
export const EXPORT_WIDTH_MIN = CORE_EXPORT_WIDTH_MIN;
export const EXPORT_WIDTH_MAX = CORE_EXPORT_WIDTH_MAX;

export const ROLLS_PATH = '/rolls';
export const STARRED_ROLLS_PATH = '/rolls/starred';

export interface RollFilters {
  rejected?: boolean;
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
  triageStatus?: import('./batches.js').TriageStatus | null;
  batchId?: string | null;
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
 * print preset id or custom `WxH` value; `units`, `orientation`, `dpi`, `bleed`,
 * and `crop` are validated by the print module.
 */
export interface PrintExportQuery {
  size: string | null;
  units?: string | null;
  orientation?: string | null;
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

export type RollHttpResult =
  | { kind: 'json'; status: number; body: unknown; allow?: string }
  | {
      kind: 'file';
      body: Uint8Array | string;
      contentType: string;
      filename: string;
      /** Defaults to inline so `<img>` and public shares keep displaying. */
      disposition?: 'inline' | 'attachment';
    };

/** Options for `/api/rolls/:id.{png|svg|webp|jpg|json}` and `POST /api/lab/export`. */
export interface RollExportOptions {
  format: ExportFileExtension;
  width?: string | null;
  print?: PrintExportQuery | null;
  plot?: boolean;
  includeMetadata?: boolean;
  quality?: number;
  prefix?: string | null;
  disposition?: 'inline' | 'attachment';
}

export interface LabExportBody {
  recipe: unknown;
  seed: string;
  engineVersion: string;
  name?: string | null;
  format?: ExportFileExtension;
  width?: number | null;
  scale?: number | null;
  size?: string | null;
  dpi?: number | null;
  bleed?: boolean;
  cropMarks?: boolean;
  plot?: boolean;
  includeMetadata?: boolean;
  quality?: number;
  prefix?: string | null;
  /** When true, return the JSON sidecar instead of the image. */
  sidecar?: boolean;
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
    ...(url.searchParams.get('rejected') === 'true' ? { rejected: true } : {}),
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
  if (filters.rejected) params.set('rejected', 'true');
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
  try {
    return parseExportPixelWidth(value);
  } catch (error) {
    if (error instanceof ExportWidthError) throw new RollFeedInputError(error.message);
    throw error;
  }
}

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
  exportRoll(rollId: string, options: RollExportOptions): Promise<RollHttpResult>;
  exportLab(body: unknown): Promise<RollHttpResult>;
}

/** @deprecated Prefer `buildRollDownloadName` when width and height are known. */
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
