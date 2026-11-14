import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import {
  ACHROMATIC_CHROMA,
  hexToOklch,
  interpolateRangeHex,
  oklchToHex,
  shortHueDelta
} from '../src/engines/color-v1-7-0.js';
import { createStream } from '../src/engines/rng-v1-7-0.js';
import { ENGINE_VERSION, generate, parseRecipe, RecipeError, renderSvg } from '../src/index.js';
import type { Recipe } from '../src/recipe/parse-recipe.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';
const historicalPins = ['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.5.0', '1.6.0'] as const;

function colorRecipe(designs: {
  fill: Record<string, unknown>;
  stroke: Record<string, unknown>;
  layout?: Record<string, unknown>;
  line?: Record<string, unknown>;
}): unknown {
  return {
    schemaVersion: 1,
    canvas: { width: 400, height: 300, background: '#101014' },
    layers: [
      {
        designs: {
          layout: designs.layout ?? { style: 'grid', rows: 4, columns: 6 },
          size: { min: 10, max: 10, format: 'percent', basis: 'canvas-width' },
          palette: ['#ffffff', '#000000', '#ff00aa'],
          fill: designs.fill,
          stroke: designs.stroke,
          ...(designs.line === undefined ? {} : { line: designs.line }),
          rotate: { basis: 'defined', value: 0 }
        }
      }
    ]
  };
}

function issueText(input: unknown): { paths: string[]; message: string } {
  try {
    parseRecipe(input);
  } catch (error) {
    expect(error).toBeInstanceOf(RecipeError);
    const recipeError = error as RecipeError;
    return {
      paths: recipeError.issues.map((issue) => issue.path.join('.')),
      message: recipeError.message
    };
  }
  throw new Error('expected a RecipeError');
}

function channels(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16)
  ];
}

function hueGap(from: number, to: number): number {
  return Math.abs(shortHueDelta(from, to));
}

describe('OKLCH color range interpolation', () => {
  it('reproduces from at t=0 and to at t=1, lowercase', () => {
    expect(interpolateRangeHex('#112233', '#abcdef', 0)).toBe('#112233');
    expect(interpolateRangeHex('#112233', '#abcdef', 1)).toBe('#abcdef');
    expect(interpolateRangeHex('#ABCDEF', '#112233', 0)).toBe('#abcdef');
    expect(interpolateRangeHex('#112233', '#ABCDEF', 1)).toBe('#abcdef');
  });

  it('returns the shared color for every t when from equals to', () => {
    for (const t of [0, 0.17, 0.5, 0.83, 1]) {
      expect(interpolateRangeHex('#336699', '#336699', t)).toBe('#336699');
    }
    expect(interpolateRangeHex('#AaBbCc', '#aabbcc', 0.4)).toBe('#aabbcc');
  });

  it('locks a known midpoint so the gamut mapping cannot drift', () => {
    expect(interpolateRangeHex('#ff0000', '#0000ff', 0.5)).toBe('#ba00c2');
    expect(interpolateRangeHex('#ff0000', '#0000ff', 0.5)).toBe(
      interpolateRangeHex('#FF0000', '#0000FF', 0.5)
    );
  });

  it('takes the short hue arc, so 350° to 10° passes through 0°', () => {
    expect(shortHueDelta(350, 10)).toBe(20);
    expect((350 + shortHueDelta(350, 10) * 0.5) % 360).toBe(0);
    expect(shortHueDelta(10, 350)).toBe(-20);

    const from = oklchToHex({ l: 0.7, c: 0.08, h: 350 });
    const to = oklchToHex({ l: 0.7, c: 0.08, h: 10 });
    const mid = hexToOklch(interpolateRangeHex(from, to, 0.5));
    expect(Math.min(mid.h, 360 - mid.h)).toBeLessThan(5);
    expect(hueGap(mid.h, 180)).toBeGreaterThan(90);

    const magenta = hexToOklch('#ff00aa');
    const orange = hexToOklch('#ff5500');
    expect(magenta.h).toBeGreaterThan(340);
    expect(orange.h).toBeLessThan(50);
    const wrapped = hexToOklch(interpolateRangeHex('#ff00aa', '#ff5500', 0.5));
    expect(Math.min(wrapped.h, 360 - wrapped.h)).toBeLessThan(30);
    expect(hueGap(wrapped.h, 180)).toBeGreaterThan(90);
  });

  it('uses the chromatic endpoint hue when the other chroma is below the epsilon', () => {
    expect(ACHROMATIC_CHROMA).toBe(1e-4);
    expect(hexToOklch('#808080').c).toBeLessThan(ACHROMATIC_CHROMA);
    expect(hexToOklch('#000000').c).toBeLessThan(ACHROMATIC_CHROMA);
    expect(hexToOklch('#ffffff').c).toBeLessThan(ACHROMATIC_CHROMA);

    const redHue = hexToOklch('#ff0000').h;
    for (const t of [0.25, 0.5, 0.75]) {
      const mixed = hexToOklch(interpolateRangeHex('#808080', '#ff0000', t));
      expect(hueGap(mixed.h, redHue)).toBeLessThan(1);
      const otherEnd = hexToOklch(interpolateRangeHex('#ff0000', '#808080', t));
      expect(hueGap(otherEnd.h, redHue)).toBeLessThan(1);
    }

    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const [r, g, b] = channels(interpolateRangeHex('#000000', '#ffffff', t));
      expect(r).toBe(g);
      expect(g).toBe(b);
      const [r2, g2, b2] = channels(interpolateRangeHex('#1a1a1a', '#f4f4f4', t));
      expect(r2).toBe(g2);
      expect(g2).toBe(b2);
    }
  });

  it('is continuous along the segment, not a handful of steps', () => {
    const samples = Array.from({ length: 101 }, (_, index) =>
      interpolateRangeHex('#ff00aa', '#ff5500', index / 100)
    );
    expect(new Set(samples).size).toBeGreaterThan(80);
    let maxStep = 0;
    for (let index = 1; index < samples.length; index += 1) {
      const previous = samples[index - 1];
      const next = samples[index];
      if (previous === undefined || next === undefined) continue;
      const [pr, pg, pb] = channels(previous);
      const [nr, ng, nb] = channels(next);
      maxStep = Math.max(maxStep, Math.abs(pr - nr), Math.abs(pg - ng), Math.abs(pb - nb));
    }
    expect(maxStep).toBeLessThanOrEqual(8);
    expect(samples[0]).toBe('#ff00aa');
    expect(samples[100]).toBe('#ff5500');
  });
});

describe('color range basis (engine 1.7.0)', () => {
  it('draws one fill t and one stroke t from independent streams', () => {
    const fill = { basis: 'range' as const, from: '#ff00aa', to: '#ff5500' };
    const stroke = { basis: 'range' as const, from: '#4cc9f0', to: '#ffd60a' };
    const recipe = parseRecipe(colorRecipe({ fill, stroke, line: { width: 2, format: 'pixel' } }));
    const scene = generate(recipe, goldenSeed);
    expect(scene.engineVersion).toBe('2.0.0');
    expect(ENGINE_VERSION).toBe('2.0.0');
    expect(generate(recipe, goldenSeed)).toEqual(scene);

    const fillStream = createStream(goldenSeed, 0, 'fill');
    const strokeStream = createStream(goldenSeed, 0, 'stroke');
    expect(scene.items.map((item) => item.fill)).toEqual(
      scene.items.map(() => interpolateRangeHex(fill.from, fill.to, fillStream.float()))
    );
    expect(scene.items.map((item) => item.stroke)).toEqual(
      scene.items.map(() => interpolateRangeHex(stroke.from, stroke.to, strokeStream.float()))
    );
    expect(new Set(scene.items.map((item) => item.fill)).size).toBeGreaterThan(8);
    expect(new Set(scene.items.map((item) => item.stroke)).size).toBeGreaterThan(8);
    expect(scene.items.map((item) => item.fill)).not.toEqual(scene.items.map((item) => item.stroke));
    expect(generate(recipe, 'other').items.map((item) => item.fill)).not.toEqual(
      scene.items.map((item) => item.fill)
    );
  });

  it('paints every triangle the shared color when from equals to', () => {
    const recipe = parseRecipe(
      colorRecipe({
        fill: { basis: 'range', from: '#336699', to: '#336699' },
        stroke: { basis: 'range', from: '#ABCDEF', to: '#abcdef' }
      })
    );
    const scene = generate(recipe, goldenSeed);
    expect(scene.items.every((item) => item.fill === '#336699' && item.stroke === '#abcdef')).toBe(true);
  });

  it('does not move position, rotation, or the other color when only one side is a range', () => {
    const base = parseRecipe(
      colorRecipe({
        fill: { basis: 'palette-random' },
        stroke: { basis: 'defined', color: '#ffffff' }
      })
    ) as Recipe;
    const layer = base.layers[0];
    if (layer === undefined) throw new Error('missing layer');
    const fillRanged: Recipe = {
      ...base,
      layers: [
        {
          ...layer,
          designs: {
            ...layer.designs,
            fill: { basis: 'range', from: '#ff00aa', to: '#ff5500' }
          }
        }
      ]
    };
    const strokeRanged: Recipe = {
      ...base,
      layers: [
        {
          ...layer,
          designs: {
            ...layer.designs,
            stroke: { basis: 'range', from: '#4cc9f0', to: '#ffd60a' }
          }
        }
      ]
    };
    const original = generate(base, 'keep');
    const fills = generate(fillRanged, 'keep');
    const strokes = generate(strokeRanged, 'keep');
    const placed = (scene: typeof original) =>
      scene.items.map(({ x, y, rotation, size, lineWidth }) => ({ x, y, rotation, size, lineWidth }));
    expect(placed(fills)).toEqual(placed(original));
    expect(placed(strokes)).toEqual(placed(original));
    expect(fills.items.map((item) => item.stroke)).toEqual(original.items.map((item) => item.stroke));
    expect(strokes.items.map((item) => item.fill)).toEqual(original.items.map((item) => item.fill));
    expect(fills.items.map((item) => item.fill)).not.toEqual(original.items.map((item) => item.fill));
    expect(strokes.items.map((item) => item.stroke)).not.toEqual(original.items.map((item) => item.stroke));
  });

  it('match-stroke copies the sampled range stroke and does not draw a fill t', () => {
    const stroke = { basis: 'range' as const, from: '#00ffff', to: '#00ffff' };
    const open = generate(
      parseRecipe(colorRecipe({ fill: { basis: 'none' }, stroke, line: { width: 2, format: 'pixel' } })),
      goldenSeed
    );
    const matched = generate(
      parseRecipe(
        colorRecipe({
          fill: { basis: 'match-stroke', colors: ['#00FFFF'] },
          stroke,
          line: { width: 2, format: 'pixel' }
        })
      ),
      goldenSeed
    );
    const strokeStream = createStream(goldenSeed, 0, 'stroke');
    const expected = open.items.map(() => interpolateRangeHex('#00ffff', '#00ffff', strokeStream.float()));
    expect(open.items.map((item) => item.stroke)).toEqual(expected);
    expect(matched.items.map((item) => item.stroke)).toEqual(expected);
    expect(matched.items.every((item) => item.fill === item.stroke && item.fill === '#00ffff')).toBe(true);
    expect(open.items.every((item) => item.fill === null)).toBe(true);
  });

  it('samples a range on the tessellate path from the same streams', () => {
    const fill = { basis: 'range' as const, from: '#ff00aa', to: '#ff5500' };
    const recipe = parseRecipe(
      colorRecipe({
        fill,
        stroke: { basis: 'none' },
        layout: { style: 'tessellate', columns: 4 }
      })
    );
    const scene = generate(recipe, goldenSeed);
    expect(scene.items.length).toBeGreaterThan(4);
    const fillStream = createStream(goldenSeed, 0, 'fill');
    expect(scene.items.map((item) => item.fill)).toEqual(
      scene.items.map(() => interpolateRangeHex(fill.from, fill.to, fillStream.float()))
    );
    expect(scene.items.every((item) => item.rotation === 0 || item.rotation === 180)).toBe(true);
  });

  it('rejects invalid endpoints with the Zod path', () => {
    const badFrom = issueText(
      colorRecipe({
        fill: { basis: 'range', from: 'red', to: '#ffffff' },
        stroke: { basis: 'none' }
      })
    );
    expect(badFrom.paths).toContain('layers.0.designs.fill.from');
    expect(badFrom.message).toContain('layers[0].designs.fill.from');
    expect(badFrom.message).toContain('expected a #rrggbb color');

    const short = issueText(
      colorRecipe({
        fill: { basis: 'range', from: '#fff', to: '#ffffff' },
        stroke: { basis: 'none' }
      })
    );
    expect(short.paths).toContain('layers.0.designs.fill.from');

    const badStroke = issueText(
      colorRecipe({
        fill: { basis: 'none' },
        stroke: { basis: 'range', from: '#112233', to: '#gg0000' }
      })
    );
    expect(badStroke.paths).toContain('layers.0.designs.stroke.to');
    expect(badStroke.message).toContain('layers[0].designs.stroke.to');

    const missing = issueText(
      colorRecipe({
        fill: { basis: 'range', to: '#ffffff' },
        stroke: { basis: 'none' }
      })
    );
    expect(missing.paths.some((path) => path.startsWith('layers.0.designs.fill'))).toBe(true);
    expect(missing.message).toContain('layers[0].designs.fill');
  });

  it('engines before 1.7.0 reject a range and still roll earlier color bases', () => {
    const ranged = parseRecipe(
      colorRecipe({
        fill: { basis: 'range', from: '#ff00aa', to: '#ff5500' },
        stroke: { basis: 'none' }
      })
    );
    for (const pin of historicalPins) {
      expect(() => generate(ranged, goldenSeed, pin)).toThrow(
        new RegExp(`engine ${pin.replaceAll('.', '\\.')} does not support color basis range`)
      );
    }
    const defined = parseRecipe(
      colorRecipe({
        fill: { basis: 'defined', color: '#ff00aa' },
        stroke: { basis: 'defined', color: '#ffffff' }
      })
    );
    const oldest = generate(defined, goldenSeed, '1.0.0');
    const current = generate(defined, goldenSeed);
    expect(current.engineVersion).toBe('2.0.0');
    const { engineVersion: _oldest, ...oldestArt } = oldest;
    const { engineVersion: _current, ...currentArt } = current;
    expect(currentArt).toEqual(oldestArt);
  });
});

describe('color range goldens', () => {
  for (const name of ['color-range', 'color-range-stroke', 'color-range-lightness'] as const) {
    it(`${name}: scene JSON, SVG, and PNG for seed golden`, async () => {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, `${name}.json`), 'utf8')));
      const scene = generate(recipe, goldenSeed, '1.7.0');
      expect(scene.engineVersion).toBe('1.7.0');
      const current = generate(recipe, goldenSeed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      const { engineVersion: _pinned, ...pinnedArt } = scene;
      const { engineVersion: _current, ...currentArt } = current;
      expect(currentArt).toEqual(pinnedArt);
      expect(renderSvg(current)).toBe(renderSvg(scene));
      await expect(`${JSON.stringify(scene, null, 2)}\n`).toMatchFileSnapshot(
        join('__goldens__', 'v1', `${name}.scene.json`)
      );
      const svg = renderSvg(scene);
      await expect(svg).toMatchFileSnapshot(join('__goldens__', 'v1', `${name}.svg`));
      const png = new Resvg(svg, { fitTo: { mode: 'original' }, font: { loadSystemFonts: false } })
        .render()
        .asPng();
      await expect(png).toMatchFileSnapshot(join('__goldens__', 'v1', `${name}.png`));
    });
  }
});
