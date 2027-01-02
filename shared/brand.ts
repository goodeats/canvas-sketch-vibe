/**
 * Public product brand for titles, OG tags, headers, login, and share pages.
 * Keep `public/manifest.webmanifest` and `public/offline.html` in sync with
 * this value and `APP_DESCRIPTION`. Repo / package ids stay canvas-sketch-vibe.
 */
export const APP_BRAND = 'trAIngles';

/** Default page description; matches `public/manifest.webmanifest`. */
export const APP_DESCRIPTION = 'Generative triangle rolls.';

/** `Lab — trAIngles`, or just `trAIngles` for the root document. */
export function pageTitle(page?: string): string {
  const trimmed = page?.trim();
  return trimmed ? `${trimmed} — ${APP_BRAND}` : APP_BRAND;
}

export const ARTIST_NAME = 'Pat Needham';
