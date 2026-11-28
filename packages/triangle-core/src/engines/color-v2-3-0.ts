/**
 * Frozen with engine 2.3.0. OKLCH interpolation for fill/stroke basis `range`,
 * plus lightness-only tone shifts (PAT-117). Do not edit; a color-math change
 * is a new engine file.
 *
 * `t = 0` returns `from` and `t = 1` returns `to` as lowercase `#rrggbb` with no conversion.
 * Equal endpoints (case-insensitive) return that lowercase color for every `t`.
 *
 * Otherwise L and C lerp, and hue takes the short arc. When the two arcs are equal
 * (180°), hue increases: the signed delta is in (-180, 180]. If either endpoint's
 * chroma is below `ACHROMATIC_CHROMA`, both hues become the other endpoint's hue
 * (a gray has no meaningful hue). Both endpoints achromatic → hue 0, a lightness ramp.
 *
 * Gamut, deterministic on one JS Math implementation: OKLCH → OKLab → linear sRGB,
 * clip each channel to [0, 1], encode IEC 61966-2-1 sRGB, `Math.round` to 8-bit
 * (half towards +∞), lowercase hex. Matrices are Björn Ottosson's OKLab (2021).
 * No native color library, so the same input yields the same hex on every platform
 * that runs this engine's Node Math.
 */

/** Chroma at or below this is achromatic. Above float noise, below a visible OKLCH chroma. */
export const ACHROMATIC_CHROMA = 1e-4;

export interface Oklch {
  /** OKLab lightness, about 0–1. */
  l: number;
  /** OKLab chroma. */
  c: number;
  /** Hue degrees in [0, 360). */
  h: number;
}

const SRGB_TO_LINEAR = 0.04045;
const LINEAR_TO_SRGB = 0.0031308;

function normalizeHue(hue: number): number {
  const wrapped = hue % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

/** Signed short-arc delta in (-180, 180]. Equal arcs increase hue. */
export function shortHueDelta(from: number, to: number): number {
  let delta = normalizeHue(to) - normalizeHue(from);
  if (delta > 180) delta -= 360;
  if (delta <= -180) delta += 360;
  return delta;
}

function srgbChannelToLinear(channel: number): number {
  const encoded = channel / 255;
  if (encoded <= SRGB_TO_LINEAR) return encoded / 12.92;
  return ((encoded + 0.055) / 1.055) ** 2.4;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function linearChannelToSrgb8(linear: number): number {
  const clipped = clamp01(linear);
  const encoded = clipped <= LINEAR_TO_SRGB ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
  return Math.round(clamp01(encoded) * 255);
}

function hexByte(channel: number): string {
  return channel.toString(16).padStart(2, '0');
}

export function normalizeHex(color: string): string {
  return color.toLowerCase();
}

function parseHex(color: string): [number, number, number] {
  const hex = normalizeHex(color).slice(1);
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16)
  ];
}

function linearSrgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
}

function oklabToLinearSrgb(l: number, a: number, b: number): [number, number, number] {
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;
  return [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3
  ];
}

export function hexToOklch(color: string): Oklch {
  const [r, g, b] = parseHex(color);
  const [l, a, bLab] = linearSrgbToOklab(
    srgbChannelToLinear(r),
    srgbChannelToLinear(g),
    srgbChannelToLinear(b)
  );
  const c = Math.hypot(a, bLab);
  let h = Math.atan2(bLab, a) * (180 / Math.PI);
  if (h < 0) h += 360;
  return { l, c, h };
}

export function oklchToHex(color: Oklch): string {
  const hue = (normalizeHue(color.h) * Math.PI) / 180;
  const a = color.c * Math.cos(hue);
  const b = color.c * Math.sin(hue);
  const [r, g, bLin] = oklabToLinearSrgb(color.l, a, b);
  return `#${hexByte(linearChannelToSrgb8(r))}${hexByte(linearChannelToSrgb8(g))}${hexByte(linearChannelToSrgb8(bLin))}`;
}

function resolveHues(from: Oklch, to: Oklch): { from: number; to: number } {
  const fromAchromatic = from.c < ACHROMATIC_CHROMA;
  const toAchromatic = to.c < ACHROMATIC_CHROMA;
  if (fromAchromatic && toAchromatic) return { from: 0, to: 0 };
  if (fromAchromatic) return { from: to.h, to: to.h };
  if (toAchromatic) return { from: from.h, to: from.h };
  return { from: from.h, to: to.h };
}

/** OKLCH lerp used by `interpolateRangeHex` once endpoints and exact `t` are handled. */
export function interpolateOklch(from: Oklch, to: Oklch, t: number): Oklch {
  const hues = resolveHues(from, to);
  return {
    l: from.l + (to.l - from.l) * t,
    c: from.c + (to.c - from.c) * t,
    h: normalizeHue(hues.from + shortHueDelta(hues.from, hues.to) * t)
  };
}

/**
 * Uniform OKLCH mix. `t` is on the closed interval [0, 1]. The generator draws
 * `t` from `RandomStream.float()`, which is [0, 1), the same half-open unit as
 * every other stream in this engine.
 */
export function interpolateRangeHex(from: string, to: string, t: number): string {
  const start = normalizeHex(from);
  const end = normalizeHex(to);
  if (start === end || t === 0) return start;
  if (t === 1) return end;
  return oklchToHex(interpolateOklch(hexToOklch(start), hexToOklch(end), t));
}

/**
 * Shift OKLCH lightness while keeping C and h. `shift`: L' = clamp(L + amount, 0, 1).
 * `proportional`: L' = clamp(L + amount · Lp, 0, 1) where Lp is the sampled pixel's OKLCH L.
 * Back to sRGB via the same linear→gamma, per-channel clip, round path as range fills.
 */
export function applyToneHex(
  color: string,
  mode: 'shift' | 'proportional',
  amount: number,
  pixelL: number
): string {
  const oklch = hexToOklch(color);
  const delta = mode === 'shift' ? amount : amount * pixelL;
  return oklchToHex({ l: clamp01(oklch.l + delta), c: oklch.c, h: oklch.h });
}
