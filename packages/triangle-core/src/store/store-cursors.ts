import { StoreError } from './store-error.js';

/** Shared keyset cursor helpers for recipe and roll list pages. */

export function encodeKeysetCursor(timeKey: 'createdAt' | 'updatedAt', at: string, id: string): string {
  return Buffer.from(JSON.stringify({ [timeKey]: at, id }), 'utf8').toString('base64url');
}

export function decodeKeysetCursor(
  cursor: string,
  timeKey: 'createdAt' | 'updatedAt',
  errorMessage: string
): { at: string; id: string } {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    const at = (parsed as Record<string, unknown> | null)?.[timeKey];
    const id = (parsed as { id?: unknown } | null)?.id;
    if (typeof at !== 'string' || at.length === 0 || typeof id !== 'string' || id.length === 0) {
      throw new Error('invalid');
    }
    return { at, id };
  } catch {
    throw new StoreError(errorMessage);
  }
}

export function clampListLimit(limit: number | undefined, fallback: number, max: number): number {
  if (limit === undefined || !Number.isFinite(limit)) return fallback;
  return Math.min(max, Math.max(1, Math.trunc(limit)));
}
