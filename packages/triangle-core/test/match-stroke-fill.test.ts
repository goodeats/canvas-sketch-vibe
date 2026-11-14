import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { interpolateRangeHex } from '../src/engines/color-v1-7-0.js';
import { createStream } from '../src/engines/rng-v1-7-0.js';
import { ENGINE_VERSION, generate, parseRecipe, renderSvg } from '../src/index.js';
import type { Recipe } from '../src/recipe/parse-recipe.js';
import type { Scene, SceneItem } from '../src/scene.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';
const palette = ['#ff3366', '#33ccff', '#ffee33'];
const rangeStroke = { basis: 'range' as const, from: '#ff3366', to: '#33ccff' };
const definedStroke = { basis: 'defined' as const, color: '#ff3366' };
const paletteStroke = { basis: 'palette-random' as const };
const matchColors = { basis: 'match-stroke' as const, colors: palette };

function recipe(fill: Record<string, unknown>, stroke: Record<string, unknown>): Recipe {
  return parseRecipe({
    schemaVersion: 1,
    canvas: { width: 240, height: 160, background: '#101018' },
    layers: [
      {
        designs: {
          layout: { style: 'grid', rows: 3, columns: 4 },
          size: { min: 36, max: 36, format: 'pixel' },
          palette,
          fill,
          stroke,
          line: { width: 3, format: 'pixel' },
          rotate: { basis: 'defined', value: 0 }
        }
      }
    ]
  });
}

function filledWithStroke(scene: Scene): void {
  expect(scene.items.length).toBeGreaterThan(0);
  for (const item of scene.items) {
    expect(item.stroke).toEqual(expect.any(String));
    expect(item.fill).toBe(item.stroke);
  }
}

function interior(svg: string, item: SceneItem): { r: number; g: number; b: number } {
  const rendered = new Resvg(svg, { fitTo: { mode: 'original' }, font: { loadSystemFonts: false } }).render();
  const index = (Math.floor(item.y) * rendered.width + Math.floor(item.x)) * 4;
  const pixels = rendered.pixels;
  const r = pixels[index];
  const g = pixels[index + 1];
  const b = pixels[index + 2];
  const a = pixels[index + 3];
  if (r === undefined || g === undefined || b === undefined || a === undefined) {
    throw new Error(`no pixel at ${item.x},${item.y}`);
  }
  expect(a).toBeGreaterThan(200);
  return { r, g, b };
}

function channel(hex: string, offset: number): number {
  return Number.parseInt(hex.slice(offset, offset + 2), 16);
}

describe('match-stroke fills with the sampled stroke', () => {
  it('copies a range stroke onto every triangle, including hexes that are not in colors', () => {
    const matched = generate(recipe(matchColors, rangeStroke), goldenSeed);
    const open = generate(recipe({ basis: 'none' }, rangeStroke), goldenSeed);
    filledWithStroke(matched);

    const strokeStream = createStream(goldenSeed, 0, 'stroke');
    const expected = open.items.map(() =>
      interpolateRangeHex(rangeStroke.from, rangeStroke.to, strokeStream.float())
    );
    expect(matched.items.map((item) => item.stroke)).toEqual(expected);
    expect(open.items.map((item) => item.stroke)).toEqual(expected);
    expect(matched.items.map((item) => item.fill)).toEqual(expected);

    const listed = new Set(palette.map((color) => color.toLowerCase()));
    expect(expected.some((color) => !listed.has(color))).toBe(true);

    const placed = (scene: Scene) =>
      scene.items.map(({ x, y, size, rotation, lineWidth }) => ({ x, y, size, rotation, lineWidth }));
    expect(placed(matched)).toEqual(placed(open));
  });

  it('copies a defined stroke when that hex is in colors', () => {
    const scene = generate(recipe(matchColors, definedStroke), goldenSeed);
    filledWithStroke(scene);
    expect(scene.items.every((item) => item.fill === '#ff3366' && item.stroke === '#ff3366')).toBe(true);
  });

  it('copies a palette-random stroke when that hex is in colors', () => {
    const scene = generate(recipe(matchColors, paletteStroke), goldenSeed);
    filledWithStroke(scene);
    expect(new Set(scene.items.map((item) => item.stroke)).size).toBeGreaterThan(1);
  });

  it('paints the PNG interior with the stroke colour for range, defined, and palette-random', () => {
    for (const stroke of [rangeStroke, definedStroke, paletteStroke]) {
      const scene = generate(recipe(matchColors, stroke), goldenSeed);
      const svg = renderSvg(scene);
      const inside = scene.items.filter((item) => item.x > 40 && item.x < 200 && item.y > 40 && item.y < 120);
      expect(inside.length).toBeGreaterThan(0);
      for (const item of inside) {
        if (item.fill === null) throw new Error('expected a fill');
        const pixel = interior(svg, item);
        expect(pixel.r).toBe(channel(item.fill, 1));
        expect(pixel.g).toBe(channel(item.fill, 3));
        expect(pixel.b).toBe(channel(item.fill, 5));
      }
    }
  });

  it('keeps 1.5.0 and 1.6.0 discrete matches, and records that 1.7.0 leaves range strokes hollow', () => {
    const defined = recipe(matchColors, definedStroke);
    const random = recipe(matchColors, paletteStroke);
    for (const pin of ['1.5.0', '1.6.0', '1.7.0'] as const) {
      filledWithStroke(generate(defined, goldenSeed, pin));
      filledWithStroke(generate(random, goldenSeed, pin));
    }
    const ranged = recipe(matchColors, rangeStroke);
    for (const pin of ['1.5.0', '1.6.0'] as const) {
      expect(() => generate(ranged, goldenSeed, pin)).toThrow(
        new RegExp(`engine ${pin.replaceAll('.', '\\.')} does not support color basis range`)
      );
    }
    const frozen = generate(ranged, goldenSeed, '1.7.0');
    expect(frozen.items.every((item) => item.fill === null && item.stroke !== null)).toBe(true);
  });
});

describe('match-stroke fill goldens', () => {
  for (const name of ['match-stroke-range', 'match-stroke-defined', 'match-stroke-palette-random'] as const) {
    it(`${name}: scene JSON, SVG, and PNG for seed golden`, async () => {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, `${name}.json`), 'utf8')));
      const scene = generate(recipe, goldenSeed, '2.0.0');
      expect(scene.engineVersion).toBe('2.0.0');
      const current = generate(recipe, goldenSeed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      expect(ENGINE_VERSION).toBe('2.1.0');
      expect(scene.items.every((item) => item.fill === item.stroke && item.fill !== null)).toBe(true);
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
