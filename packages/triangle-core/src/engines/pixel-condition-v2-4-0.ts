import type { PixelCondition } from '../recipe/schema-v1.js';
import type { RgbaPixel } from './image-v2-1-0.js';

/**
 * Frozen with engine 2.4.0. Shared pixel-condition maths (PAT-116), reused by
 * later engines that import this file or copy it. Float64 only. OKLab matrices
 * are Björn Ottosson's (2021), the same coefficients as color-v1-7-0.
 * Do not edit; a maths change is a new engine file.
 *
 * #ff0000 → OKLab L≈0.627955, a≈0.224863, b≈0.125846.
 */

/** OKLCH chroma below this has no hue. Same threshold as engine 1.7.0. */
export const ACHROMATIC_CHROMA = 1e-4;

export interface Oklab {
  l: number;
  a: number;
  b: number;
}

const SRGB_TO_LINEAR = 0.04045;

export function srgb8ToLinear(channel: number): number {
  const encoded = channel / 255;
  if (encoded <= SRGB_TO_LINEAR) return encoded / 12.92;
  return ((encoded + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance of linear sRGB, 0..1. */
export function relativeLuminance(pixel: RgbaPixel): number {
  return 0.2126 * srgb8ToLinear(pixel.r) + 0.7152 * srgb8ToLinear(pixel.g) + 0.0722 * srgb8ToLinear(pixel.b);
}

export function linearSrgbToOklab(r: number, g: number, b: number): Oklab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  };
}

export function srgb8ToOklab(pixel: RgbaPixel): Oklab {
  return linearSrgbToOklab(srgb8ToLinear(pixel.r), srgb8ToLinear(pixel.g), srgb8ToLinear(pixel.b));
}

export function hexToOklab(color: string): Oklab {
  const hex = color.slice(1);
  return srgb8ToOklab({
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
    a: 255
  });
}

/** Euclidean distance in OKLab, ΔE_OK. */
export function oklabDeltaE(left: Oklab, right: Oklab): number {
  return Math.hypot(left.l - right.l, left.a - right.a, left.b - right.b);
}

export interface Hsl {
  /** Degrees in [0, 360). 360 is folded to 0. */
  h: number;
  s: number;
  l: number;
}

/** Standard sRGB HSL. `s === 0` is achromatic (hue is not meaningful). */
export function srgbToHsl(r8: number, g8: number, b8: number): Hsl {
  const r = r8 / 255;
  const g = g8 / 255;
  const b = b8 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return { h: 0, s: 0, l };
  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue: number;
  if (max === r) hue = (g - b) / delta + (g < b ? 6 : 0);
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  hue *= 60;
  if (hue >= 360) hue = 0;
  return { h: hue, s, l };
}

export interface Oklch {
  l: number;
  c: number;
  /** Degrees in [0, 360). */
  h: number;
}

export function oklabToOklch(lab: Oklab): Oklch {
  const c = Math.hypot(lab.a, lab.b);
  let h = Math.atan2(lab.b, lab.a) * (180 / Math.PI);
  if (h < 0) h += 360;
  if (h >= 360) h = 0;
  return { l: lab.l, c, h };
}

/**
 * Inclusive hue range. `min > max` wraps (330..30). 0 and 360 are the same hue.
 * A span of 0..360 is the whole circle.
 */
export function hueInRange(hue: number, min: number, max: number): boolean {
  const h = hue >= 360 ? 0 : hue;
  if (min === 0 && max === 360) return true;
  if (min <= max) return (h >= min && h <= max) || (h === 0 && max === 360);
  return h >= min || h <= max || (h === 0 && (min === 360 || max === 360));
}

function channelInRange(value: number, min: number, max: number, hue: boolean, hueDefined: boolean): boolean {
  if (hue && !hueDefined) return false;
  if (hue) return hueInRange(value, min, max);
  return value >= min && value <= max;
}

function matchSample(pixel: RgbaPixel, match: NonNullable<PixelCondition['match']>): boolean {
  if (match.type === 'color') {
    return oklabDeltaE(srgb8ToOklab(pixel), hexToOklab(match.color)) <= match.tolerance;
  }
  const hue = match.channel === 'hsl-h' || match.channel === 'oklch-h';
  if (match.channel === 'luminance') {
    return channelInRange(relativeLuminance(pixel), match.min, match.max, false, true);
  }
  if (match.channel === 'hsl-h' || match.channel === 'hsl-s' || match.channel === 'hsl-l') {
    const hsl = srgbToHsl(pixel.r, pixel.g, pixel.b);
    const value = match.channel === 'hsl-h' ? hsl.h : match.channel === 'hsl-s' ? hsl.s : hsl.l;
    return channelInRange(value, match.min, match.max, hue, hsl.s !== 0);
  }
  const oklch = oklabToOklch(srgb8ToOklab(pixel));
  const value = match.channel === 'oklch-l' ? oklch.l : match.channel === 'oklch-c' ? oklch.c : oklch.h;
  return channelInRange(value, match.min, match.max, hue, oklch.c >= ACHROMATIC_CHROMA);
}

/**
 * `(match ∧ alpha)`, then XOR `invert`. No-sample (`null`, e.g. a degenerate
 * draw rect) is always false, including when `invert` is set. Contain letterbox
 * is transparent alpha 0 in this engine (not no-sample). An omitted `alpha`
 * rejects `a < 128` (engine 1.4.0's "no colour" rule) before invert.
 */
export function pixelConditionMatches(sample: RgbaPixel | null, condition: PixelCondition): boolean {
  if (sample === null) return false;
  const matched = condition.match === undefined ? true : matchSample(sample, condition.match);
  const alphaOk =
    condition.alpha === undefined
      ? sample.a >= 128
      : sample.a >= condition.alpha.min && sample.a <= condition.alpha.max;
  const passed = matched && alphaOk;
  return condition.invert ? !passed : passed;
}
