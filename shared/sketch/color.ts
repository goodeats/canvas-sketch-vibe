export type ColorInputFormat = 'hex' | 'rgb' | 'hsl';

export interface ParsedColor {
  r: number;
  g: number;
  b: number;
  /** 0–1 */
  a: number;
}

const HEX_SHORT = /^#([0-9a-fA-F]{3,4})$/;
const HEX_LONG = /^#([0-9a-fA-F]{6,8})$/;
const RGB = /^rgba?\(\s*([\d.]+%?)\s*,\s*([\d.]+%?)\s*,\s*([\d.]+%?)(?:\s*,\s*([\d.]+%?))?\s*\)$/i;
const HSL = /^hsla?\(\s*([\d.]+)\s*,\s*([\d.]+%?)\s*,\s*([\d.]+%?)(?:\s*,\s*([\d.]+%?))?\s*\)$/i;

function expandHexDigit(pair: string): string {
  return pair.length === 1 ? pair + pair : pair;
}

function parseHexChannel(value: string): number | null {
  const normalized = value.endsWith('%')
    ? Math.round((Number(value.replace('%', '')) / 100) * 255)
    : Number(value);
  if (!Number.isFinite(normalized) || normalized < 0 || normalized > 255) {
    return null;
  }
  return Math.round(normalized);
}

function parseAlphaChannel(value: string | undefined, fallback = 1): number {
  if (value === undefined) {
    return fallback;
  }
  const normalized = value.endsWith('%') ? Number(value.replace('%', '')) / 100 : Number(value);
  if (!Number.isFinite(normalized)) {
    return fallback;
  }
  return value.endsWith('%')
    ? clamp01(normalized)
    : normalized > 1
      ? clamp01(normalized / 255)
      : clamp01(normalized);
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function clamp255(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)));
}

function parseHueDegrees(value: string): number | null {
  const hue = Number(value);
  if (!Number.isFinite(hue)) {
    return null;
  }
  return ((hue % 360) + 360) % 360;
}

function parsePercentChannel(value: string): number | null {
  const normalized = value.endsWith('%') ? Number(value.replace('%', '')) : Number(value);
  if (!Number.isFinite(normalized)) {
    return null;
  }
  const ratio = value.endsWith('%') || normalized > 1 ? normalized / 100 : normalized;
  return clamp01(ratio);
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rp = 0;
  let gp = 0;
  let bp = 0;

  if (h < 60) {
    rp = c;
    gp = x;
  } else if (h < 120) {
    rp = x;
    gp = c;
  } else if (h < 180) {
    gp = c;
    bp = x;
  } else if (h < 240) {
    gp = x;
    bp = c;
  } else if (h < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  return {
    r: clamp255((rp + m) * 255),
    g: clamp255((gp + m) * 255),
    b: clamp255((bp + m) * 255)
  };
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

  if (delta !== 0) {
    if (max === rn) {
      h = ((gn - bn) / delta) % 6;
    } else if (max === gn) {
      h = (bn - rn) / delta + 2;
    } else {
      h = (rn - gn) / delta + 4;
    }
    h *= 60;
    if (h < 0) {
      h += 360;
    }
  }

  return { h, s, l };
}

function parseHexColor(value: string): ParsedColor | null {
  const trimmed = value.trim();
  if (!trimmed.startsWith('#')) {
    return null;
  }

  const shortMatch = trimmed.match(HEX_SHORT);
  if (shortMatch) {
    const digits = shortMatch[1];
    const expanded = [...digits].map((digit) => expandHexDigit(digit)).join('');
    const r = parseInt(expanded.slice(0, 2), 16);
    const g = parseInt(expanded.slice(2, 4), 16);
    const b = parseInt(expanded.slice(4, 6), 16);
    const a = expanded.length === 8 ? parseInt(expanded.slice(6, 8), 16) / 255 : 1;
    return { r, g, b, a: clamp01(a) };
  }

  const longMatch = trimmed.match(HEX_LONG);
  if (!longMatch) {
    return null;
  }

  const digits = longMatch[1];
  const r = parseInt(digits.slice(0, 2), 16);
  const g = parseInt(digits.slice(2, 4), 16);
  const b = parseInt(digits.slice(4, 6), 16);
  const a = digits.length === 8 ? parseInt(digits.slice(6, 8), 16) / 255 : 1;
  return { r, g, b, a: clamp01(a) };
}

export function parseSketchColorInput(value: string, format: ColorInputFormat): ParsedColor | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  if (format === 'hex') {
    const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
    return parseHexColor(withHash);
  }

  if (format === 'rgb') {
    const match = trimmed.match(RGB);
    if (!match) {
      return null;
    }
    const r = parseHexChannel(match[1]);
    const g = parseHexChannel(match[2]);
    const b = parseHexChannel(match[3]);
    if (r === null || g === null || b === null) {
      return null;
    }
    return { r, g, b, a: parseAlphaChannel(match[4]) };
  }

  const match = trimmed.match(HSL);
  if (!match) {
    return null;
  }
  const h = parseHueDegrees(match[1]);
  const s = parsePercentChannel(match[2]);
  const l = parsePercentChannel(match[3]);
  if (h === null || s === null || l === null) {
    return null;
  }
  const rgb = hslToRgb(h, s, l);
  return { ...rgb, a: parseAlphaChannel(match[4]) };
}

export function normalizeSketchColor(value: string): string | null {
  const parsed =
    parseSketchColorInput(value, 'hex') ??
    parseSketchColorInput(value, 'rgb') ??
    parseSketchColorInput(value, 'hsl');
  if (!parsed) {
    return null;
  }
  return formatSketchColorStorage(parsed);
}

function toHexByte(channel: number): string {
  return clamp255(channel).toString(16).padStart(2, '0');
}

export function formatSketchColorStorage(parsed: ParsedColor): string {
  const hex = `#${toHexByte(parsed.r)}${toHexByte(parsed.g)}${toHexByte(parsed.b)}`;
  if (parsed.a >= 1) {
    return hex;
  }
  return `${hex}${toHexByte(parsed.a * 255)}`;
}

export function formatSketchColorForInput(color: string, format: ColorInputFormat): string {
  const parsed = parseSketchColorInput(color, 'hex');
  if (!parsed) {
    return color;
  }

  if (format === 'hex') {
    const body = `${toHexByte(parsed.r)}${toHexByte(parsed.g)}${toHexByte(parsed.b)}`.toUpperCase();
    return body;
  }

  if (format === 'rgb') {
    if (parsed.a < 1) {
      return `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${roundAlpha(parsed.a)})`;
    }
    return `rgb(${parsed.r}, ${parsed.g}, ${parsed.b})`;
  }

  const { h, s, l } = rgbToHsl(parsed.r, parsed.g, parsed.b);
  const hue = Math.round(h);
  const sat = Math.round(s * 100);
  const light = Math.round(l * 100);
  if (parsed.a < 1) {
    return `hsla(${hue}, ${sat}%, ${light}%, ${roundAlpha(parsed.a)})`;
  }
  return `hsl(${hue}, ${sat}%, ${light}%)`;
}

function roundAlpha(alpha: number): number {
  return Math.round(alpha * 1000) / 1000;
}

export function sketchColorToCss(color: string): string {
  const parsed = parseSketchColorInput(color, 'hex');
  if (!parsed) {
    return color;
  }
  if (parsed.a >= 1) {
    return formatSketchColorStorage(parsed);
  }
  return `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${roundAlpha(parsed.a)})`;
}

export function sketchColorHex6(color: string): string {
  const parsed = parseSketchColorInput(color, 'hex');
  if (!parsed) {
    return '#000000';
  }
  return `#${toHexByte(parsed.r)}${toHexByte(parsed.g)}${toHexByte(parsed.b)}`;
}

export function sketchColorAlphaPercent(color: string): number {
  const parsed = parseSketchColorInput(color, 'hex');
  if (!parsed) {
    return 100;
  }
  return Math.round(parsed.a * 100);
}

export interface SketchColorChannelDrafts {
  hex: string;
  r: string;
  g: string;
  b: string;
  h: string;
  s: string;
  l: string;
}

function parseChannel255(value: string): number | null {
  const normalized = Number(value.trim());
  if (!Number.isFinite(normalized)) {
    return null;
  }
  return clamp255(normalized);
}

export function sketchColorChannelDrafts(color: string): SketchColorChannelDrafts {
  const parsed = parseSketchColorInput(color, 'hex');
  if (!parsed) {
    return { hex: '', r: '0', g: '0', b: '0', h: '0', s: '0', l: '0' };
  }

  const { h, s, l } = rgbToHsl(parsed.r, parsed.g, parsed.b);
  return {
    hex: `${toHexByte(parsed.r)}${toHexByte(parsed.g)}${toHexByte(parsed.b)}`.toUpperCase(),
    r: String(parsed.r),
    g: String(parsed.g),
    b: String(parsed.b),
    h: String(Math.round(h)),
    s: String(Math.round(s * 100)),
    l: String(Math.round(l * 100))
  };
}

export function parseSketchColorFromChannels(
  format: ColorInputFormat,
  drafts: SketchColorChannelDrafts
): ParsedColor | null {
  if (format === 'hex') {
    const raw = drafts.hex.trim();
    if (!raw) {
      return null;
    }
    return parseSketchColorInput(raw.startsWith('#') ? raw : `#${raw}`, 'hex');
  }

  if (format === 'rgb') {
    const r = parseChannel255(drafts.r);
    const g = parseChannel255(drafts.g);
    const b = parseChannel255(drafts.b);
    if (r === null || g === null || b === null) {
      return null;
    }
    return { r, g, b, a: 1 };
  }

  const h = parseHueDegrees(drafts.h.trim());
  const s = parsePercentChannel(drafts.s.trim().endsWith('%') ? drafts.s.trim() : `${drafts.s.trim()}%`);
  const l = parsePercentChannel(drafts.l.trim().endsWith('%') ? drafts.l.trim() : `${drafts.l.trim()}%`);
  if (h === null || s === null || l === null) {
    return null;
  }
  return { ...hslToRgb(h, s, l), a: 1 };
}

export function applySketchColorAlpha(color: string, percent: number): string | null {
  const parsed = parseSketchColorInput(color, 'hex');
  if (!parsed) {
    return null;
  }
  return formatSketchColorStorage({ ...parsed, a: clamp01(percent / 100) });
}

/** Splits stored sketch colors into opaque RGB for Three.js and combined opacity. */
export function resolveSketchColorForMaterial(
  color: string,
  baseOpacity: number
): { color: string; opacity: number } {
  const parsed = parseSketchColorInput(color, 'hex');
  if (!parsed) {
    return { color, opacity: baseOpacity };
  }
  return {
    color: sketchColorHex6(color),
    opacity: clamp01(baseOpacity * parsed.a)
  };
}
