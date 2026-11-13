import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { createStream } from '../src/engines/rng-v1-6-0.js';
import { ENGINE_VERSION, generate, parseRecipe, RecipeError, renderSvg } from '../src/index.js';
import type { Recipe } from '../src/recipe/parse-recipe.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';
const historicalPins = ['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.5.0'] as const;

function lineRecipe(line: Record<string, unknown>, overrides?: { size?: Record<string, unknown> }): unknown {
  return {
    schemaVersion: 1,
    canvas: { width: 1000, height: 800, background: '#101014' },
    layers: [
      {
        designs: {
          layout: { style: 'grid', rows: 3, columns: 4 },
          size: { min: 10, max: 10, format: 'percent', basis: 'canvas-width', ...overrides?.size },
          palette: ['#ffffff'],
          fill: { basis: 'none' },
          stroke: { basis: 'defined', color: '#ffffff' },
          line,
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

function artwork(scene: ReturnType<typeof generate>) {
  const { engineVersion: _engineVersion, ...rest } = scene;
  return rest;
}

describe('line width ranges (engine 1.6.0)', () => {
  it('keeps a fixed width on the number form and draws nothing from the line stream', () => {
    const recipe = parseRecipe(lineRecipe({ width: 4, format: 'pixel' }));
    const pinned = generate(recipe, goldenSeed, '1.5.0');
    const current = generate(recipe, goldenSeed);
    expect(current.engineVersion).toBe('1.7.0');
    expect(ENGINE_VERSION).toBe('1.7.0');
    expect(artwork(current)).toEqual(artwork(pinned));
    expect(current.items.every((item) => item.lineWidth === 4)).toBe(true);
  });

  it('treats {min: x, max: x} as the fixed number x', () => {
    const fixed = generate(
      parseRecipe(lineRecipe({ width: 1.25, format: 'percent', basis: 'canvas-width' })),
      'equal'
    );
    const range = generate(
      parseRecipe(lineRecipe({ width: { min: 1.25, max: 1.25 }, format: 'percent', basis: 'canvas-width' })),
      'equal'
    );
    expect(range).toEqual(fixed);
    expect(range.items.every((item) => item.lineWidth === 12.5)).toBe(true);
  });

  it('samples 0.5–2% of canvas width inside the half-open range, with variation', () => {
    const recipe = parseRecipe(
      JSON.parse(readFileSync(join(recipesRoot, 'stroke-width-range.json'), 'utf8'))
    );
    const scene = generate(recipe, goldenSeed);
    expect(scene.engineVersion).toBe(ENGINE_VERSION);
    expect(scene.items).toHaveLength(24);
    const widths = scene.items.map((item) => item.lineWidth);
    for (const width of widths) {
      expect(width).toBeGreaterThanOrEqual(4);
      expect(width).toBeLessThan(16);
    }
    expect(new Set(widths).size).toBeGreaterThan(1);
    expect(generate(recipe, goldenSeed)).toEqual(scene);
    expect(generate(recipe, 'other').items.map((item) => item.lineWidth)).not.toEqual(widths);

    const stream = createStream(goldenSeed, 0, 'line');
    expect(widths).toEqual(
      Array.from({ length: widths.length }, () => (stream.range(0.5, 2) / 100) * recipe.canvas.width)
    );
  });

  it('covers pixel and percent formats on size, canvas-width, and canvas-height', () => {
    const cases = [
      {
        line: { width: { min: 2, max: 6 }, format: 'pixel', basis: 'size' },
        inside: (width: number) => width >= 2 && width < 6
      },
      {
        line: { width: { min: 2, max: 6 }, format: 'pixel', basis: 'canvas-height' },
        inside: (width: number) => width >= 2 && width < 6
      },
      {
        line: { width: { min: 0.5, max: 2 }, format: 'percent', basis: 'canvas-width' },
        inside: (width: number) => width >= 5 && width < 20
      },
      {
        line: { width: { min: 1, max: 2 }, format: 'percent', basis: 'canvas-height' },
        inside: (width: number) => width >= 8 && width < 16
      },
      {
        line: { width: { min: 10, max: 20 }, format: 'percent', basis: 'size' },
        inside: (width: number) => width >= 10 && width < 20
      }
    ] as const;

    for (const { line, inside } of cases) {
      const scene = generate(parseRecipe(lineRecipe(line)), goldenSeed);
      expect(scene.items.length).toBeGreaterThan(1);
      expect(scene.items.every((item) => inside(item.lineWidth))).toBe(true);
      expect(new Set(scene.items.map((item) => item.lineWidth)).size).toBeGreaterThan(1);
    }

    const sizeBasis = generate(
      parseRecipe(
        lineRecipe(
          { width: { min: 10, max: 40 }, format: 'percent', basis: 'size' },
          { size: { min: 8, max: 16, format: 'percent', basis: 'canvas-width' } }
        )
      ),
      goldenSeed
    );
    const shrink = 0.5 + 2 * (0.5 / Math.cos(Math.PI / 6));
    for (const item of sizeBasis.items) {
      const raw = item.size + item.lineWidth * shrink;
      const percent = (item.lineWidth / raw) * 100;
      expect(percent).toBeGreaterThanOrEqual(10 - 1e-9);
      expect(percent).toBeLessThan(40 + 1e-9);
    }
  });

  it('does not move position, rotation, fill, or stroke when only the line range changes', () => {
    const baseRecipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, 'green-field.json'), 'utf8')));
    const ranged: Recipe = {
      ...baseRecipe,
      layers: [
        {
          ...baseRecipe.layers[0]!,
          designs: {
            ...baseRecipe.layers[0]!.designs,
            line: { width: { min: 1, max: 8 }, format: 'percent', basis: 'size' }
          }
        }
      ]
    };
    const base = generate(baseRecipe, 'keep');
    const varied = generate(ranged, 'keep');
    const marks = (scene: typeof base) =>
      scene.items.map(({ x, y, rotation, fill, stroke }) => ({ x, y, rotation, fill, stroke }));
    expect(marks(varied)).toEqual(marks(base));
    expect(varied.items.map((item) => item.lineWidth)).not.toEqual(base.items.map((item) => item.lineWidth));
  });

  it('keeps each layer on its own line stream', () => {
    const layer = (width: { min: number; max: number }) => ({
      designs: {
        layout: { style: 'grid' as const, rows: 2, columns: 2 },
        size: { min: 20, max: 20, format: 'pixel' as const },
        palette: ['#ffffff'],
        fill: { basis: 'none' as const },
        stroke: { basis: 'defined' as const, color: '#ffffff' },
        line: { width, format: 'pixel' as const }
      }
    });
    const first = generate(
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 200, height: 200, background: '#000000' },
        layers: [layer({ min: 1, max: 3 }), layer({ min: 4, max: 8 })]
      }),
      goldenSeed
    );
    const changedTop = generate(
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 200, height: 200, background: '#000000' },
        layers: [layer({ min: 1, max: 3 }), layer({ min: 10, max: 12 })]
      }),
      goldenSeed
    );
    const layer0 = (scene: typeof first) => scene.items.filter((item) => item.layer === 0);
    expect(layer0(changedTop)).toEqual(layer0(first));
    expect(first.items.filter((item) => item.layer === 1).map((item) => item.lineWidth)).not.toEqual(
      changedTop.items.filter((item) => item.layer === 1).map((item) => item.lineWidth)
    );
  });

  it('rejects negative widths and a max below min with a path', () => {
    const negative = issueText(lineRecipe({ width: -1 }));
    expect(negative.paths).toContain('layers.0.designs.line.width');
    expect(negative.message).toContain('layers[0].designs.line.width');

    const backwards = issueText(lineRecipe({ width: { min: 2, max: 0.5 } }));
    expect(backwards.paths).toContain('layers.0.designs.line.width.max');
    expect(backwards.message).toContain('max must be >= min');

    const negativeMin = issueText(lineRecipe({ width: { min: -0.1, max: 1 } }));
    expect(negativeMin.paths.some((path) => path.startsWith('layers.0.designs.line.width'))).toBe(true);
    expect(negativeMin.message).toContain('layers[0].designs.line.width');
  });

  it('engines before 1.6.0 reject a width range and still roll a fixed width', () => {
    const ranged = parseRecipe(
      lineRecipe({ width: { min: 0.5, max: 2 }, format: 'percent', basis: 'canvas-width' })
    );
    for (const pin of historicalPins) {
      expect(() => generate(ranged, goldenSeed, pin)).toThrow(
        new RegExp(`engine ${pin.replaceAll('.', '\\.')} does not support line width range`)
      );
    }
    const fixed = parseRecipe(lineRecipe({ width: 2, format: 'percent', basis: 'canvas-width' }));
    const oldest = generate(fixed, goldenSeed, '1.0.0');
    expect(artwork(generate(fixed, goldenSeed))).toEqual(artwork(oldest));
  });
});

describe('stroke-width-range goldens', () => {
  it('scene JSON, SVG, and PNG for seed golden', async () => {
    const recipe = parseRecipe(
      JSON.parse(readFileSync(join(recipesRoot, 'stroke-width-range.json'), 'utf8'))
    );
    const pinned = generate(recipe, goldenSeed, '1.6.0');
    expect(pinned.engineVersion).toBe('1.6.0');
    const current = generate(recipe, goldenSeed);
    expect(current.engineVersion).toBe(ENGINE_VERSION);
    const { engineVersion: _pinned, ...pinnedArt } = pinned;
    const { engineVersion: _current, ...currentArt } = current;
    expect(currentArt).toEqual(pinnedArt);
    expect(renderSvg(current)).toBe(renderSvg(pinned));
    await expect(`${JSON.stringify(pinned, null, 2)}\n`).toMatchFileSnapshot(
      join('__goldens__', 'v1', 'stroke-width-range.scene.json')
    );
    const svg = renderSvg(pinned);
    await expect(svg).toMatchFileSnapshot(join('__goldens__', 'v1', 'stroke-width-range.svg'));
    const png = new Resvg(svg, { fitTo: { mode: 'original' }, font: { loadSystemFonts: false } })
      .render()
      .asPng();
    await expect(png).toMatchFileSnapshot(join('__goldens__', 'v1', 'stroke-width-range.png'));
  });
});
