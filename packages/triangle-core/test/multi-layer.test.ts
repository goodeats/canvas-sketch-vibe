import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION, generate, parseRecipe, RecipeError, renderSvg } from '../src/index.js';
import type { Scene, SceneItem } from '../src/scene.js';

const packageRoot = join(import.meta.dirname, '..');
const recipesRoot = join(packageRoot, 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';

const layeredStroke = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, 'layered-stroke.json'), 'utf8')));
const multiplyOverLight = parseRecipe(
  JSON.parse(readFileSync(join(recipesRoot, 'multiply-over-light.json'), 'utf8'))
);
const screenOverDark = parseRecipe(
  JSON.parse(readFileSync(join(recipesRoot, 'screen-over-dark.json'), 'utf8'))
);

const canvas = { width: 40, height: 40, background: '#ffffff' };
const triangle = (layer: number, fill: string, extra: Partial<SceneItem> = {}): SceneItem => ({
  shape: 'triangle',
  layer,
  x: 20,
  y: 22,
  size: 36,
  rotation: 0,
  fill,
  stroke: null,
  lineWidth: 0,
  ...extra
});

function pixelAt(svg: string, x: number, y: number): { r: number; g: number; b: number; a: number } {
  const rendered = new Resvg(svg, { fitTo: { mode: 'original' }, font: { loadSystemFonts: false } }).render();
  const index = (Math.floor(y) * rendered.width + Math.floor(x)) * 4;
  const pixels = rendered.pixels;
  const r = pixels[index];
  const g = pixels[index + 1];
  const b = pixels[index + 2];
  const a = pixels[index + 3];
  if (r === undefined || g === undefined || b === undefined || a === undefined) {
    throw new Error(`no pixel at ${x},${y}`);
  }
  return { r, g, b, a };
}

function within(actual: number, expected: number, tolerance: number) {
  expect(
    Math.abs(actual - expected),
    `expected ${actual} within ${tolerance} of ${expected}`
  ).toBeLessThanOrEqual(tolerance);
}

function minimalLayer(count = 2) {
  return {
    designs: {
      layout: { style: 'random' as const, count },
      size: { min: 8, max: 8, format: 'pixel' as const },
      palette: ['#ffffff'],
      fill: { basis: 'none' as const }
    }
  };
}

describe('multi-layer recipes (engine 1.2.0)', () => {
  it('omits scene.layers for a default single-layer recipe so goldens stay identical', () => {
    const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, 'grid-minimal.json'), 'utf8')));
    const scene = generate(recipe, goldenSeed);
    expect(scene.engineVersion).toBe('1.2.0');
    expect(scene.layers).toBeUndefined();
    expect(renderSvg(scene)).not.toContain('mix-blend-mode');
    expect(renderSvg(scene)).not.toContain('opacity="');
  });

  it('stamps scene.layers for more than one layer and wraps only non-default layers in SVG', () => {
    const scene = generate(layeredStroke, goldenSeed);
    expect(scene.engineVersion).toBe(ENGINE_VERSION);
    expect(scene.layers).toEqual([
      { index: 0, name: 'fill', opacity: 1, blend: 'normal' },
      { index: 1, name: 'stroke', opacity: 0.6, blend: 'normal' }
    ]);
    expect(scene.items.filter((item) => item.layer === 0)).toHaveLength(420);
    expect(scene.items.filter((item) => item.layer === 1)).toHaveLength(380);
    const svg = renderSvg(scene);
    expect(svg).toContain('<g opacity="0.6" style="mix-blend-mode:normal">');
    expect(svg.match(/<g opacity=/g)?.length).toBe(1);
  });

  for (const [name, recipe] of [
    ['layered-stroke', layeredStroke],
    ['multiply-over-light', multiplyOverLight],
    ['screen-over-dark', screenOverDark]
  ] as const) {
    it(`${name}: scene JSON and SVG goldens for seed golden`, async () => {
      const scene = generate(recipe, goldenSeed);
      expect(generate(recipe, goldenSeed)).toEqual(scene);
      await expect(`${JSON.stringify(scene, null, 2)}\n`).toMatchFileSnapshot(
        join('__goldens__', 'v1', `${name}.scene.json`)
      );
      await expect(renderSvg(scene)).toMatchFileSnapshot(join('__goldens__', 'v1', `${name}.svg`));
    });
  }

  it('keeps layer 0 byte-identical when a second layer is appended', () => {
    const single = parseRecipe({
      schemaVersion: 1,
      canvas: { width: 200, height: 200, background: '#112233' },
      layers: [minimalLayer(12)]
    });
    const appended = parseRecipe({
      schemaVersion: 1,
      canvas: { width: 200, height: 200, background: '#112233' },
      layers: [
        minimalLayer(12),
        {
          opacity: 0.5,
          designs: {
            layout: { style: 'random', count: 9 },
            size: { min: 10, max: 14, format: 'pixel' },
            palette: ['#ff0000'],
            fill: { basis: 'defined', color: '#ff0000' }
          }
        }
      ]
    });
    const base = generate(single, 'keep');
    const stacked = generate(appended, 'keep');
    expect(stacked.items.filter((item) => item.layer === 0)).toEqual(base.items);
    expect(stacked.items.some((item) => item.layer === 1)).toBe(true);
  });

  it('re-keys streams by layer index, so reordering layers changes their items', () => {
    const fill = {
      designs: {
        layout: { style: 'random' as const, count: 6 },
        size: { min: 10, max: 18, format: 'pixel' as const },
        palette: ['#ff0000', '#00ff00'],
        fill: { basis: 'palette-random' as const },
        rotate: { basis: 'random' as const }
      }
    };
    const stroke = {
      opacity: 0.6,
      designs: {
        layout: { style: 'random' as const, count: 6 },
        size: { min: 12, max: 20, format: 'pixel' as const },
        palette: ['#ffffff'],
        fill: { basis: 'none' as const },
        stroke: { basis: 'defined' as const, color: '#ffffff' }
      }
    };
    const forward = generate(
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 120, height: 120, background: '#000000' },
        layers: [fill, stroke]
      }),
      'order'
    );
    const reversed = generate(
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 120, height: 120, background: '#000000' },
        layers: [stroke, fill]
      }),
      'order'
    );
    expect(forward.items.filter((item) => item.layer === 0).map(({ x, y }) => ({ x, y }))).not.toEqual(
      reversed.items.filter((item) => item.layer === 1).map(({ x, y }) => ({ x, y }))
    );
  });

  it('lays out every layer in the canvas frame today, so identical grids coincide', () => {
    const grid = {
      designs: {
        layout: { style: 'grid' as const, rows: 3, columns: 3 },
        size: { min: 12, max: 12, format: 'pixel' as const },
        palette: ['#ffffff'],
        fill: { basis: 'defined' as const, color: '#ffffff' }
      }
    };
    const scene = generate(
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 90, height: 60, background: '#000000' },
        layers: [grid, { ...grid, opacity: 0.5 }]
      }),
      'frame'
    );
    const layer0 = scene.items.filter((item) => item.layer === 0).map(({ x, y }) => ({ x, y }));
    const layer1 = scene.items.filter((item) => item.layer === 1).map(({ x, y }) => ({ x, y }));
    expect(layer0).toEqual(layer1);
    expect(layer0[0]).toEqual({ x: 0, y: 0 });
    expect(layer0[8]).toEqual({ x: 90, y: 60 });
  });

  it('rejects 9 layers', () => {
    expect(() =>
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 40, height: 40, background: '#000000' },
        layers: Array.from({ length: 9 }, () => minimalLayer())
      })
    ).toThrow(RecipeError);
    try {
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 40, height: 40, background: '#000000' },
        layers: Array.from({ length: 9 }, () => minimalLayer())
      });
    } catch (error) {
      expect(error).toBeInstanceOf(RecipeError);
      expect((error as RecipeError).message).toMatch(/layers/);
      expect((error as RecipeError).issues[0]?.path).toEqual(['layers']);
    }
  });

  it('rejects an item-sum overflow and names the offending layer index', () => {
    try {
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 40, height: 40, background: '#000000' },
        layers: [minimalLayer(150_000), minimalLayer(50_001)]
      });
      expect.fail('expected RecipeError');
    } catch (error) {
      expect(error).toBeInstanceOf(RecipeError);
      const issues = (error as RecipeError).issues;
      expect(issues.some((issue) => issue.path.join('.') === 'layers.1')).toBe(true);
      expect((error as RecipeError).message).toMatch(/layer 1/);
      expect((error as RecipeError).message).toMatch(/200000/);
    }
  });

  it('accepts a total of exactly 200000 items across layers', () => {
    const recipe = parseRecipe({
      schemaVersion: 1,
      canvas: { width: 40, height: 40, background: '#000000' },
      layers: [minimalLayer(100_000), minimalLayer(100_000)]
    });
    expect(recipe.layers).toHaveLength(2);
  });

  it('rejects a non-finite or out-of-range opacity at layers[i].opacity', () => {
    const invalid = [Number.NaN, Number.POSITIVE_INFINITY, -0.1, 1.01];
    for (const opacity of invalid) {
      try {
        parseRecipe({
          schemaVersion: 1,
          canvas: { width: 40, height: 40, background: '#000000' },
          layers: [{ ...minimalLayer(), opacity }]
        });
        expect.fail(`expected RecipeError for opacity ${opacity}`);
      } catch (error) {
        expect(error).toBeInstanceOf(RecipeError);
        expect(
          (error as RecipeError).issues.some((issue) => issue.path.join('.') === 'layers.0.opacity')
        ).toBe(true);
      }
    }
  });

  it('rejects an unknown blend mode', () => {
    try {
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 40, height: 40, background: '#000000' },
        layers: [{ ...minimalLayer(), blend: 'overlay' }]
      });
      expect.fail('expected RecipeError');
    } catch (error) {
      expect(error).toBeInstanceOf(RecipeError);
      expect((error as RecipeError).issues.some((issue) => issue.path.join('.') === 'layers.0.blend')).toBe(
        true
      );
    }
  });
});

describe('PNG blend-mode parity (resvg)', () => {
  const overlap = (
    blend: 'normal' | 'multiply' | 'screen',
    overlay: string,
    background = '#ffffff'
  ): Scene => ({
    sceneVersion: 1,
    engineVersion: ENGINE_VERSION,
    schemaVersion: 1,
    seed: blend,
    canvas: { ...canvas, background },
    layers: [
      { index: 0, opacity: 1, blend: 'normal' },
      { index: 1, opacity: blend === 'normal' ? 0.5 : 1, blend }
    ],
    items: [triangle(0, '#ffff00'), triangle(1, overlay)]
  });

  it('normal at opacity 0.5 composites red over yellow toward orange', () => {
    const pixel = pixelAt(renderSvg(overlap('normal', '#ff0000')), 20, 22);
    expect(pixel.a).toBeGreaterThan(200);
    within(pixel.r, 255, 8);
    within(pixel.g, 128, 20);
    within(pixel.b, 0, 8);
  });

  it('multiply of red over yellow is red', () => {
    const pixel = pixelAt(renderSvg(overlap('multiply', '#ff0000')), 20, 22);
    expect(pixel.a).toBeGreaterThan(200);
    within(pixel.r, 255, 8);
    within(pixel.g, 0, 12);
    within(pixel.b, 0, 8);
  });

  it('screen of cyan over navy lightens toward cyan', () => {
    const scene: Scene = {
      sceneVersion: 1,
      engineVersion: ENGINE_VERSION,
      schemaVersion: 1,
      seed: 'screen',
      canvas: { width: 40, height: 40, background: '#000000' },
      layers: [
        { index: 0, opacity: 1, blend: 'normal' },
        { index: 1, opacity: 1, blend: 'screen' }
      ],
      items: [triangle(0, '#000080'), triangle(1, '#00ffff')]
    };
    const pixel = pixelAt(renderSvg(scene), 20, 22);
    expect(pixel.a).toBeGreaterThan(200);
    within(pixel.r, 0, 12);
    within(pixel.g, 255, 12);
    within(pixel.b, 255, 12);
  });
});
