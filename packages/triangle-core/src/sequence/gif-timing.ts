/** GIF graphic-control delays are centiseconds. Browsers clamp values under 2 to 10. */
export const MIN_GIF_DELAY_CS = 2;

/** Hosted `retile_gif` may resample timing up to this fps. */
export const RETILE_GIF_FPS_MAX = 50;

/** Convert gifenc / sharp millisecond delays to GIF centiseconds. */
export function delayMsToCs(delayMs: number): number {
  if (!Number.isFinite(delayMs) || delayMs < 0) {
    throw new Error('triangle encode: GIF frame delay must be a non-negative number of milliseconds');
  }
  return Math.max(0, Math.round(delayMs / 10));
}

/** Convert GIF centiseconds to the millisecond delay gifenc expects. */
export function delayCsToMs(delayCs: number): number {
  if (!Number.isFinite(delayCs) || delayCs < 0) {
    throw new Error('triangle encode: GIF frame delay must be a non-negative number of centiseconds');
  }
  return Math.round(delayCs) * 10;
}

/**
 * Clamp a GIF delay to at least {@link MIN_GIF_DELAY_CS} centiseconds.
 * Matches typical browser behaviour for very short graphic-control delays.
 */
export function clampGifDelayCs(delayCs: number): number {
  const rounded = Math.round(delayCs);
  if (!Number.isFinite(rounded) || rounded < 0) {
    throw new Error('triangle encode: GIF frame delay must be a non-negative number of centiseconds');
  }
  return Math.max(MIN_GIF_DELAY_CS, rounded);
}

/** Clamp millisecond delays the same way as {@link clampGifDelayCs}. */
export function clampGifDelayMs(delayMs: number): number {
  return delayCsToMs(clampGifDelayCs(delayMsToCs(delayMs)));
}

/**
 * Build per-frame millisecond delays for encoding.
 * When `fps` is set, every frame uses `1000 / fps` (clamped). Otherwise source delays are preserved and clamped.
 */
export function resolveGifEncodeDelaysMs(input: {
  frameCount: number;
  sourceDelaysMs?: number[];
  fps?: number;
}): number[] {
  if (!Number.isInteger(input.frameCount) || input.frameCount < 1) {
    throw new Error('triangle encode: sequence has no frames');
  }
  if (input.fps !== undefined) {
    if (!Number.isFinite(input.fps) || input.fps <= 0) {
      throw new Error('triangle encode: --fps must be a positive number');
    }
    const delayMs = clampGifDelayMs(1000 / input.fps);
    return Array.from({ length: input.frameCount }, () => delayMs);
  }
  const source = input.sourceDelaysMs;
  if (!source || source.length !== input.frameCount) {
    throw new Error(
      `triangle encode: expected ${input.frameCount} source GIF delays, got ${source?.length ?? 0}`
    );
  }
  return source.map((delayMs) => clampGifDelayMs(delayMs));
}
