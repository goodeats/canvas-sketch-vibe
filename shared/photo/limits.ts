/** Recipe-embedded PNG cap (engine 2.3.0+ / PAT-118). */
export const RECIPE_PNG_MAX_BYTES = 512 * 1024;
export const RECIPE_PNG_MAX_EDGE = 1024;

/**
 * Raw phone-photo upload budget for the Lab normalize fallback and sketch HEIC
 * intake. Client conversion usually finishes first; this only bounds the rare
 * desktop-HEIC multipart path before sharp/heic-decode run.
 */
export const PHOTO_UPLOAD_MAX_BYTES = 15 * 1024 * 1024;
export const PHOTO_UPLOAD_MAX_MB = 15;

/** Stepped long-edge shrink factor used by client and server fit loops. */
export const PHOTO_DOWNSCALE_FACTOR = 0.85;
export const PHOTO_FIT_MAX_ATTEMPTS = 32;

export function dimensionsForMaxEdge(
  width: number,
  height: number,
  maxEdge: number
): { width: number; height: number } {
  const edge = Math.max(width, height);
  if (edge <= maxEdge) return { width, height };
  const scale = maxEdge / edge;
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale))
  };
}

export function nextMaxEdge(maxEdge: number): number | null {
  const next = Math.floor(maxEdge * PHOTO_DOWNSCALE_FACTOR);
  if (next < 1 || next >= maxEdge) return null;
  return next;
}
