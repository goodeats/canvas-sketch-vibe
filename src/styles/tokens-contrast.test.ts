import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

type Rgb = { r: number; g: number; b: number; a: number };

type Oklch = { l: number; c: number; h: number; a: number };

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../styles.css'), 'utf8');

function block(selector: ':root' | '.dark'): string {
  const pattern = selector === ':root' ? /:root\s*\{([^}]*)\}/ : /\.dark\s*\{([^}]*)\}/;
  const match = css.match(pattern);
  if (!match?.[1]?.includes('--background')) throw new Error(`missing ${selector} tokens`);
  return match[1];
}

function tokens(source: string): Record<string, Oklch> {
  const found: Record<string, Oklch> = {};
  const pattern = /--([a-z0-9-]+):\s*oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+)%?)?\s*\)/g;
  for (const match of source.matchAll(pattern)) {
    const alpha = match[5] === undefined ? 1 : Number(match[5]) / 100;
    found[match[1]] = { l: Number(match[2]), c: Number(match[3]), h: Number(match[4]), a: alpha };
  }
  return found;
}

function oklchToSrgb({ l, c, h, a }: Oklch): Rgb {
  const hue = (h * Math.PI) / 180;
  const labA = c * Math.cos(hue);
  const labB = c * Math.sin(hue);
  const l_ = l + 0.3963377774 * labA + 0.2158037573 * labB;
  const m_ = l - 0.1055613458 * labA - 0.0638541728 * labB;
  const s_ = l - 0.0894841775 * labA - 1.291485548 * labB;
  const long = l_ ** 3;
  const mid = m_ ** 3;
  const short = s_ ** 3;
  const linear = {
    r: 4.0767416621 * long - 3.3077115913 * mid + 0.2309699292 * short,
    g: -1.2684380046 * long + 2.6097574011 * mid - 0.3413193965 * short,
    b: -0.0041960863 * long - 0.7034186147 * mid + 1.707614701 * short
  };
  const encode = (channel: number) => {
    const clipped = Math.min(1, Math.max(0, channel));
    return clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
  };
  return { r: encode(linear.r), g: encode(linear.g), b: encode(linear.b), a };
}

function composite(foreground: Rgb, background: Rgb): Rgb {
  const alpha = foreground.a + background.a * (1 - foreground.a);
  const channel = (front: number, back: number) =>
    alpha === 0 ? 0 : (front * foreground.a + back * background.a * (1 - foreground.a)) / alpha;
  return {
    r: channel(foreground.r, background.r),
    g: channel(foreground.g, background.g),
    b: channel(foreground.b, background.b),
    a: alpha
  };
}

function linearize(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function luminance(color: Rgb): number {
  return 0.2126 * linearize(color.r) + 0.7152 * linearize(color.g) + 0.0722 * linearize(color.b);
}

function contrast(foreground: Rgb, background: Rgb): number {
  const painted = composite(foreground, { ...background, a: 1 });
  const high = luminance(painted);
  const low = luminance({ ...background, a: 1 });
  const [lighter, darker] = high > low ? [high, low] : [low, high];
  return (lighter + 0.05) / (darker + 0.05);
}

const light = tokens(block(':root'));
const dark = tokens(block('.dark'));
const white: Rgb = { r: 1, g: 1, b: 1, a: 1 };
const scrimTitle: Oklch = { l: 0.97, c: 0.003, h: 80, a: 1 };
const scrimMeta: Oklch = { l: 0.8, c: 0.006, h: 80, a: 1 };

const pairs: {
  name: string;
  foreground: string;
  background: string;
  minimum: number;
  literal?: 'title' | 'meta';
}[] = [
  { name: 'foreground on background', foreground: 'foreground', background: 'background', minimum: 4.5 },
  { name: 'card-foreground on card', foreground: 'card-foreground', background: 'card', minimum: 4.5 },
  {
    name: 'popover-foreground on popover',
    foreground: 'popover-foreground',
    background: 'popover',
    minimum: 4.5
  },
  {
    name: 'primary-foreground on primary',
    foreground: 'primary-foreground',
    background: 'primary',
    minimum: 4.5
  },
  {
    name: 'secondary-foreground on secondary',
    foreground: 'secondary-foreground',
    background: 'secondary',
    minimum: 4.5
  },
  {
    name: 'muted-foreground on background',
    foreground: 'muted-foreground',
    background: 'background',
    minimum: 4.5
  },
  { name: 'muted-foreground on card', foreground: 'muted-foreground', background: 'card', minimum: 4.5 },
  { name: 'muted-foreground on muted', foreground: 'muted-foreground', background: 'muted', minimum: 4.5 },
  {
    name: 'accent-foreground on accent',
    foreground: 'accent-foreground',
    background: 'accent',
    minimum: 4.5
  },
  { name: 'destructive on background', foreground: 'destructive', background: 'background', minimum: 4.5 },
  {
    name: 'destructive-foreground on destructive',
    foreground: 'destructive-foreground',
    background: 'destructive',
    minimum: 4.5
  },
  { name: 'brand on background', foreground: 'brand', background: 'background', minimum: 4.5 },
  { name: 'brand-foreground on brand', foreground: 'brand-foreground', background: 'brand', minimum: 4.5 },
  {
    name: 'sidebar-foreground on sidebar',
    foreground: 'sidebar-foreground',
    background: 'sidebar',
    minimum: 4.5
  },
  {
    name: 'sidebar-accent-foreground on sidebar-accent',
    foreground: 'sidebar-accent-foreground',
    background: 'sidebar-accent',
    minimum: 4.5
  },
  {
    name: 'muted-foreground on sidebar',
    foreground: 'muted-foreground',
    background: 'sidebar',
    minimum: 4.5
  },
  { name: 'input on background', foreground: 'input', background: 'background', minimum: 3 },
  { name: 'ring on background', foreground: 'ring', background: 'background', minimum: 3 },
  { name: 'ring on card', foreground: 'ring', background: 'card', minimum: 3 },
  { name: 'foreground on mat', foreground: 'foreground', background: 'mat', minimum: 4.5 },
  {
    name: 'scrim title on scrim over white',
    foreground: 'scrim',
    background: 'scrim',
    minimum: 4.5,
    literal: 'title'
  },
  {
    name: 'scrim meta on scrim over white',
    foreground: 'scrim',
    background: 'scrim',
    minimum: 4.5,
    literal: 'meta'
  }
];

describe('design token contrast', () => {
  it.each(['light', 'dark'] as const)('meets AA in %s', (theme) => {
    const palette = theme === 'light' ? light : dark;
    for (const pair of pairs) {
      const backgroundToken = palette[pair.background];
      const foregroundToken =
        pair.literal === 'title'
          ? scrimTitle
          : pair.literal === 'meta'
            ? scrimMeta
            : palette[pair.foreground];
      expect(backgroundToken, pair.background).toBeDefined();
      expect(foregroundToken, pair.foreground).toBeDefined();
      const background = oklchToSrgb(backgroundToken);
      const foreground = oklchToSrgb(foregroundToken);
      const ratio =
        pair.literal === undefined
          ? contrast(foreground, background)
          : contrast(foreground, composite(background, white));
      expect(ratio, `${pair.name} ${theme} ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(pair.minimum);
    }
  });

  it('matches the published body-text ratio closely enough to trust the conversion', () => {
    const ratio = contrast(oklchToSrgb(light.foreground), oklchToSrgb(light.background));
    expect(ratio).toBeGreaterThan(16.5);
    expect(ratio).toBeLessThan(17.5);
  });
});
