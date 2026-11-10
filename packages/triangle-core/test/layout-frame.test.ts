import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { resolveLayerLayoutFrame } from '../src/engines/v1-3-0.js';
import { ENGINE_VERSION, generate, parseRecipe, RecipeError, renderSvg } from '../src/index.js';
import type { Recipe, RecipeLayer } from '../src/recipe/parse-recipe.js';
import type { SceneItem } from '../src/scene.js';

const packageRoot = join(import.meta.dirname, '..');
const recipesRoot = join(packageRoot, 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';

const offsetGrids = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, 'offset-grids.json'), 'utf8')));
const centeredGrid = parseRecipe(
  JSON.parse(readFileSync(join(recipesRoot, 'undersized-centered-grid.json'), 'utf8'))
);
const gridMinimal = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, 'grid-minimal.json'), 'utf8')));
const layeredStroke = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, 'layered-stroke.json'), 'utf8')));
const multiplyOverLight = parseRecipe(
  JSON.parse(readFileSync(join(recipesRoot, 'multiply-over-light.json'), 'utf8'))
);
const screenOverDark = parseRecipe(
  JSON.parse(readFileSync(join(recipesRoot, 'screen-over-dark.json'), 'utf8'))
);

const canvas = { width: 200, height: 100, background: '#101014' };

function withoutXY(item: SceneItem) {
  const { x: _x, y: _y, ...rest } = item;
  return rest;
}

function layerDesigns(
  layout: Recipe['layers'][number]['designs']['layout'],
  extras: Partial<Recipe['layers'][number]['designs']> = {}
) {
  return {
    layout,
    size: { min: 8, max: 8, format: 'pixel' as const },
    palette: ['#ffffff'],
    fill: { basis: 'defined' as const, color: '#ffffff' },
    ...extras
  };
}

function parseLayered(layers: unknown[], size = canvas) {
  return parseRecipe({
    schemaVersion: 1,
    canvas: size,
    layers
  });
}

function issuePaths(error: unknown): string[] {
  expect(error).toBeInstanceOf(RecipeError);
  return (error as RecipeError).issues.map((issue) => issue.path.join('.'));
}

describe('resolveLayerLayoutFrame (engine 1.3.0)', () => {
  it('maps omitted frame to the full canvas at (0, 0)', () => {
    const recipe = parseLayered([{ designs: layerDesigns({ style: 'grid', rows: 2, columns: 2 }) }]);
    expect(recipe.layers[0]?.frame).toBeUndefined();
    expect(resolveLayerLayoutFrame(recipe.canvas, recipe.layers[0] as RecipeLayer)).toEqual({
      x: 0,
      y: 0,
      width: 200,
      height: 100
    });
  });

  it('resolves percent and pixel frames to the same pixel rectangle', () => {
    const percent = parseLayered([
      {
        frame: { x: -5, y: 10, width: 50, height: 40, format: 'percent' },
        designs: layerDesigns({ style: 'grid', rows: 2, columns: 2 })
      }
    ]);
    const pixel = parseLayered([
      {
        frame: { x: -10, y: 10, width: 100, height: 40, format: 'pixel' },
        designs: layerDesigns({ style: 'grid', rows: 2, columns: 2 })
      }
    ]);
    const expected = { x: -10, y: 10, width: 100, height: 40 };
    expect(resolveLayerLayoutFrame(percent.canvas, percent.layers[0] as RecipeLayer)).toEqual(expected);
    expect(resolveLayerLayoutFrame(pixel.canvas, pixel.layers[0] as RecipeLayer)).toEqual(expected);
  });

  it('resolves oversized, undersized, and negative offsets', () => {
    const recipe = parseLayered([
      {
        frame: { x: -10, y: 5, width: 130, height: 50 },
        designs: layerDesigns({ style: 'grid', rows: 2, columns: 2 })
      }
    ]);
    expect(resolveLayerLayoutFrame(recipe.canvas, recipe.layers[0] as RecipeLayer)).toEqual({
      x: -20,
      y: 5,
      width: 260,
      height: 50
    });
  });
});

describe('layout inside the frame', () => {
  it('places grid corners on the frame edges', () => {
    const recipe = parseLayered([
      {
        frame: { x: 10, y: -4, width: 80, height: 50, format: 'percent' },
        designs: layerDesigns({ style: 'grid', rows: 3, columns: 3 })
      }
    ]);
    const frame = resolveLayerLayoutFrame(recipe.canvas, recipe.layers[0] as RecipeLayer);
    const items = generate(recipe, 'corners').items;
    expect(items).toHaveLength(9);
    expect({ x: items[0]?.x, y: items[0]?.y }).toEqual({ x: frame.x, y: frame.y });
    expect({ x: items[8]?.x, y: items[8]?.y }).toEqual({
      x: frame.x + frame.width,
      y: frame.y + frame.height
    });
  });

  it('places every random item inside the frame', () => {
    const recipe = parseLayered([
      {
        frame: { x: -8, y: 12, width: 60, height: 70, format: 'percent' },
        designs: layerDesigns({ style: 'random', count: 80 })
      }
    ]);
    const frame = resolveLayerLayoutFrame(recipe.canvas, recipe.layers[0] as RecipeLayer);
    const items = generate(recipe, 'inside').items;
    expect(items).toHaveLength(80);
    for (const item of items) {
      expect(item.x).toBeGreaterThanOrEqual(frame.x);
      expect(item.x).toBeLessThanOrEqual(frame.x + frame.width);
      expect(item.y).toBeGreaterThanOrEqual(frame.y);
      expect(item.y).toBeLessThanOrEqual(frame.y + frame.height);
    }
  });

  it.each([
    ['grid', { style: 'grid' as const, rows: 4, columns: 5 }],
    ['random', { style: 'random' as const, count: 17 }]
  ])('translates %s items by exactly (Δfx, Δfy) when only x/y change', (_style, layout) => {
    const baseFrame = { x: 4, y: -6, width: 90, height: 80, format: 'percent' as const };
    const delta = { x: 12, y: -7 };
    const shiftedFrame = { ...baseFrame, x: baseFrame.x + delta.x, y: baseFrame.y + delta.y };
    const baseRecipe = parseLayered([{ frame: baseFrame, designs: layerDesigns(layout) }]);
    const shiftedRecipe = parseLayered([{ frame: shiftedFrame, designs: layerDesigns(layout) }]);
    const base = generate(baseRecipe, 'shift');
    const shifted = generate(shiftedRecipe, 'shift');
    const deltaFx =
      resolveLayerLayoutFrame(shiftedRecipe.canvas, shiftedRecipe.layers[0] as RecipeLayer).x -
      resolveLayerLayoutFrame(baseRecipe.canvas, baseRecipe.layers[0] as RecipeLayer).x;
    const deltaFy =
      resolveLayerLayoutFrame(shiftedRecipe.canvas, shiftedRecipe.layers[0] as RecipeLayer).y -
      resolveLayerLayoutFrame(baseRecipe.canvas, baseRecipe.layers[0] as RecipeLayer).y;
    expect(shifted.items).toHaveLength(base.items.length);
    for (let index = 0; index < base.items.length; index += 1) {
      const from = base.items[index];
      const to = shifted.items[index];
      if (!from || !to) throw new Error(`missing item ${index}`);
      expect(to.x).toBeCloseTo(from.x + deltaFx, 10);
      expect(to.y).toBeCloseTo(from.y + deltaFy, 10);
      expect(withoutXY(to)).toEqual(withoutXY(from));
    }
  });

  it('rescales random positions when width/height change and keeps other fields', () => {
    const origin = { x: 10, y: 20, format: 'percent' as const };
    const base = generate(
      parseLayered([
        {
          frame: { ...origin, width: 80, height: 60 },
          designs: layerDesigns({ style: 'random', count: 11 })
        }
      ]),
      'scale'
    );
    const scaled = generate(
      parseLayered([
        {
          frame: { ...origin, width: 40, height: 30 },
          designs: layerDesigns({ style: 'random', count: 11 })
        }
      ]),
      'scale'
    );
    const originPx = { x: 20, y: 20 };
    expect(scaled.items).toHaveLength(base.items.length);
    for (let index = 0; index < base.items.length; index += 1) {
      const from = base.items[index];
      const to = scaled.items[index];
      if (!from || !to) throw new Error(`missing item ${index}`);
      expect(to.x).toBeCloseTo(originPx.x + ((from.x - originPx.x) * 40) / 80, 10);
      expect(to.y).toBeCloseTo(originPx.y + ((from.y - originPx.y) * 30) / 60, 10);
      expect(withoutXY(to)).toEqual(withoutXY(from));
    }
  });

  it('leaves layer 0 items unchanged when only layer 1 frame changes', () => {
    const layer0 = {
      designs: layerDesigns(
        { style: 'random', count: 9 },
        { rotate: { basis: 'random' as const, min: 0, max: 360 } }
      )
    };
    const layer1 = {
      opacity: 0.5,
      frame: { x: 0, y: 0, width: 100, height: 100 },
      designs: layerDesigns({ style: 'grid', rows: 3, columns: 3 })
    };
    const base = generate(parseLayered([layer0, layer1]), 'isolate');
    const shifted = generate(
      parseLayered([layer0, { ...layer1, frame: { x: 15, y: -9, width: 100, height: 100 } }]),
      'isolate'
    );
    expect(shifted.items.filter((item) => item.layer === 0)).toEqual(
      base.items.filter((item) => item.layer === 0)
    );
    expect(shifted.items.filter((item) => item.layer === 1)).not.toEqual(
      base.items.filter((item) => item.layer === 1)
    );
  });

  it('keeps size and line percent bases on the canvas, not the frame', () => {
    const recipe = parseLayered([
      {
        frame: { x: 0, y: 0, width: 50, height: 50, format: 'percent' },
        designs: layerDesigns(
          { style: 'grid', rows: 2, columns: 2 },
          {
            size: { min: 10, max: 10, format: 'percent', basis: 'canvas-width' },
            fill: { basis: 'none' }
          }
        )
      }
    ]);
    const item = generate(recipe, 'bases').items[0];
    expect(item?.size).toBe(20);
    expect(item?.lineWidth).toBe(0);
  });
});

describe('frame validation', () => {
  const validLayer = { designs: layerDesigns({ style: 'grid', rows: 2, columns: 2 }) };

  it('rejects zero or negative width and height at layers[i].frame.*', () => {
    for (const [field, value] of [
      ['width', 0],
      ['width', -4],
      ['height', 0],
      ['height', -1]
    ] as const) {
      try {
        parseLayered([{ ...validLayer, frame: { [field]: value } }]);
        expect.fail(`expected RecipeError for ${field}=${value}`);
      } catch (error) {
        expect(issuePaths(error)).toContain(`layers.0.frame.${field}`);
      }
    }
  });

  it('rejects non-finite frame values at layers[i].frame.*', () => {
    for (const field of ['x', 'y', 'width', 'height'] as const) {
      for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        try {
          parseLayered([{ ...validLayer, frame: { [field]: value } }]);
          expect.fail(`expected RecipeError for ${field}=${value}`);
        } catch (error) {
          expect(issuePaths(error)).toContain(`layers.0.frame.${field}`);
        }
      }
    }
  });

  it('rejects out-of-range percent and pixel values at layers[i].frame.*', () => {
    const cases = [
      [{ x: -1000.1 }, 'layers.0.frame.x'],
      [{ y: 1001 }, 'layers.0.frame.y'],
      [{ width: 1000.01 }, 'layers.0.frame.width'],
      [{ height: 1001 }, 'layers.0.frame.height'],
      [{ format: 'pixel', x: -200_000.1 }, 'layers.0.frame.x'],
      [{ format: 'pixel', y: 200_001 }, 'layers.0.frame.y'],
      [{ format: 'pixel', width: 200_000.1 }, 'layers.0.frame.width'],
      [{ format: 'pixel', height: 200_001 }, 'layers.0.frame.height']
    ] as const;
    for (const [frame, path] of cases) {
      try {
        parseLayered([{ ...validLayer, frame }]);
        expect.fail(`expected RecipeError for ${JSON.stringify(frame)}`);
      } catch (error) {
        expect(issuePaths(error)).toContain(path);
      }
    }
  });
});

describe('absent and default frames keep 1.2.0 output', () => {
  it('matches engine 1.2.0 artwork for recipes without a frame', () => {
    for (const recipe of [gridMinimal, layeredStroke, multiplyOverLight, screenOverDark]) {
      const pinned = generate(recipe, goldenSeed, '1.2.0');
      const current = generate(recipe, goldenSeed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      const { engineVersion: _pinned, ...pinnedArtwork } = pinned;
      const { engineVersion: _current, ...currentArtwork } = current;
      expect(currentArtwork).toEqual(pinnedArtwork);
      expect(renderSvg(current)).toBe(renderSvg(pinned));
    }
  });

  it('treats an explicit default percent frame as identical to an omitted frame', () => {
    const omitted = parseLayered([
      {
        designs: layerDesigns(
          { style: 'random', count: 12 },
          { rotate: { basis: 'random' as const, min: 0, max: 360 } }
        )
      }
    ]);
    const explicit = parseLayered([
      {
        frame: { x: 0, y: 0, width: 100, height: 100 },
        designs: layerDesigns(
          { style: 'random', count: 12 },
          { rotate: { basis: 'random' as const, min: 0, max: 360 } }
        )
      }
    ]);
    expect(generate(explicit, 'default-frame')).toEqual(generate(omitted, 'default-frame'));
  });
});

describe('layout-frame goldens (scene JSON stamped 1.4.0; current engine draws the same)', () => {
  for (const [name, recipe] of [
    ['offset-grids', offsetGrids],
    ['undersized-centered-grid', centeredGrid]
  ] as const) {
    it(`${name}: scene JSON, SVG, and PNG goldens for seed golden`, async () => {
      const scene = generate(recipe, goldenSeed, '1.4.0');
      const current = generate(recipe, goldenSeed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      for (const pin of ['1.3.0', '1.4.0'] as const) {
        const { engineVersion: _pinned, ...pinnedArtwork } = generate(recipe, goldenSeed, pin);
        const { engineVersion: _current, ...currentArtwork } = current;
        expect(currentArtwork).toEqual(pinnedArtwork);
      }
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

  it('offset-grids: the top grid is the same lattice shifted by 3% width and 2% height', () => {
    const scene = generate(offsetGrids, goldenSeed);
    const layer0 = scene.items.filter((item) => item.layer === 0);
    const layer1 = scene.items.filter((item) => item.layer === 1);
    expect(layer0).toHaveLength(26 * 12);
    expect(layer1).toHaveLength(26 * 12);
    const frame0 = resolveLayerLayoutFrame(offsetGrids.canvas, offsetGrids.layers[0] as RecipeLayer);
    const frame1 = resolveLayerLayoutFrame(offsetGrids.canvas, offsetGrids.layers[1] as RecipeLayer);
    const deltaX = frame1.x - frame0.x;
    const deltaY = frame1.y - frame0.y;
    expect(deltaX).toBeCloseTo(43.2, 10);
    expect(deltaY).toBeCloseTo(62.4, 10);
    for (let index = 0; index < layer0.length; index += 1) {
      const from = layer0[index];
      const to = layer1[index];
      if (!from || !to) throw new Error(`missing item ${index}`);
      expect(to.x).toBeCloseTo(from.x + deltaX, 10);
      expect(to.y).toBeCloseTo(from.y + deltaY, 10);
    }
  });

  it('undersized-centered-grid: corners sit on the inset frame, not the canvas', () => {
    const scene = generate(centeredGrid, goldenSeed);
    expect(scene.items[0]).toMatchObject({ x: 160, y: 160 });
    expect(scene.items[63]).toMatchObject({ x: 640, y: 640 });
  });
});
