import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ENGINE_VERSION,
  generate,
  ITEM_BUDGET,
  parseRecipe,
  RecipeError,
  renderSvg,
  sierpinskiItemCount
} from '../src/index.js';
import type { SceneItem } from '../src/scene.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';
const fixtureNames = ['sierpinski-depth-0', 'sierpinski-depth-3', 'sierpinski-palette-loop'] as const;

function sierpinski(input: {
  width: number;
  height: number;
  depth?: number;
  frame?: { x: number; y: number; width: number; height: number; format?: 'percent' | 'pixel' };
  designs?: Record<string, unknown>;
  omitDepth?: boolean;
}) {
  const layout =
    input.omitDepth === true ? { style: 'sierpinski' } : { style: 'sierpinski', depth: input.depth ?? 4 };
  return {
    schemaVersion: 1,
    canvas: { width: input.width, height: input.height, background: '#101014' },
    layers: [
      {
        ...(input.frame === undefined ? {} : { frame: input.frame }),
        designs: {
          layout,
          size: { min: 5, max: 5 },
          palette: ['#264653', '#2a9d8f', '#e9c46a'],
          fill: { basis: 'palette-random' },
          ...input.designs
        }
      }
    ]
  };
}

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('expected a value');
  return value;
}

/** Same vertex math as the SVG renderer, without its 2-decimal rounding. */
function vertices(item: SceneItem): [number, number][] {
  const radius = item.size / Math.sqrt(3);
  return [0, 1, 2].map((vertex) => {
    const angle = ((item.rotation + vertex * 120) * Math.PI) / 180;
    return [item.x + radius * Math.sin(angle), item.y - radius * Math.cos(angle)];
  });
}

function sharedVertexCount(a: SceneItem, b: SceneItem): number {
  const near = ([ax, ay]: [number, number], [bx, by]: [number, number]) =>
    Math.abs(ax - bx) <= 1e-9 && Math.abs(ay - by) <= 1e-9;
  return vertices(a).filter((va) => vertices(b).some((vb) => near(va, vb))).length;
}

function issuePaths(fn: () => unknown): string[] {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(RecipeError);
    return (error as RecipeError).issues.map((issue) => issue.path.join('.'));
  }
  throw new Error('expected a RecipeError');
}

describe('sierpinski layout geometry (engine 2.15.0)', () => {
  it('depth 0 is one frame-fitted equilateral triangle', () => {
    const recipe = parseRecipe(sierpinski({ width: 400, height: 300, depth: 0 }));
    const scene = generate(recipe, goldenSeed);
    expect(scene.items).toHaveLength(1);
    const item = must(scene.items[0]);
    const side = Math.min(400, (300 * 2) / Math.sqrt(3));
    const height = (side * Math.sqrt(3)) / 2;
    const topY = (300 - height) / 2;
    expect(item.size).toBeCloseTo(side, 9);
    expect(item.rotation).toBe(0);
    expect(item.x).toBeCloseTo(200, 9);
    expect(item.y).toBeCloseTo(topY + (2 * height) / 3, 9);
  });

  it('item count is 3^depth and cells are depth-first top, BL, BR', () => {
    const recipe = parseRecipe(sierpinski({ width: 600, height: 600, depth: 2 }));
    const scene = generate(recipe, goldenSeed);
    expect(scene.items).toHaveLength(9);
    expect(sierpinskiItemCount(2)).toBe(9);

    // At depth 1 the three children are top, BL, BR. At depth 2 each of those
    // splits the same way, so indices 0..2 are the top branch's leaves.
    const topBranch = scene.items.slice(0, 3);
    const blBranch = scene.items.slice(3, 6);
    const brBranch = scene.items.slice(6, 9);
    const meanY = (items: SceneItem[]) => items.reduce((sum, item) => sum + item.y, 0) / items.length;
    const meanX = (items: SceneItem[]) => items.reduce((sum, item) => sum + item.x, 0) / items.length;
    expect(meanY(topBranch)).toBeLessThan(meanY(blBranch));
    expect(meanY(topBranch)).toBeLessThan(meanY(brBranch));
    expect(meanX(blBranch)).toBeLessThan(meanX(topBranch));
    expect(meanX(brBranch)).toBeGreaterThan(meanX(topBranch));
  });

  it('midpoints match across branches so corner triangles meet at one vertex', () => {
    const recipe = parseRecipe(sierpinski({ width: 800, height: 800, depth: 1 }));
    const scene = generate(recipe, goldenSeed);
    expect(scene.items).toHaveLength(3);
    // Classic gasket: the three corner triangles meet only at the three midpoints
    // (each pair shares exactly one vertex). Identical midpoint math keeps that join.
    expect(sharedVertexCount(must(scene.items[0]), must(scene.items[1]))).toBe(1);
    expect(sharedVertexCount(must(scene.items[0]), must(scene.items[2]))).toBe(1);
    expect(sharedVertexCount(must(scene.items[1]), must(scene.items[2]))).toBe(1);
  });

  it('makes no position RNG draws: seed changes only affect colour streams', () => {
    const recipe = parseRecipe(
      sierpinski({
        width: 400,
        height: 400,
        depth: 3,
        designs: { fill: { basis: 'defined', color: '#abcdef' } }
      })
    );
    const a = generate(recipe, 'seed-a');
    const b = generate(recipe, 'seed-b');
    expect(a.items.map((item) => [item.x, item.y, item.size, item.rotation])).toEqual(
      b.items.map((item) => [item.x, item.y, item.size, item.rotation])
    );
  });

  it('omitted depth defaults to 4', () => {
    const recipe = parseRecipe(sierpinski({ width: 200, height: 200, omitDepth: true }));
    expect(must(recipe.layers[0]).designs.layout).toEqual({ style: 'sierpinski', depth: 4 });
    expect(generate(recipe, goldenSeed).items).toHaveLength(81);
  });
});

describe('sierpinski validation', () => {
  it('rejects non-zero rotate like tessellate', () => {
    expect(() => parseRecipe(sierpinski({ width: 100, height: 100, depth: 2 }))).not.toThrow();
    expect(
      issuePaths(() =>
        parseRecipe(
          sierpinski({
            width: 100,
            height: 100,
            depth: 2,
            designs: { rotate: { basis: 'defined', value: 15 } }
          })
        )
      )
    ).toContain('layers.0.designs.rotate');
    expect(
      issuePaths(() =>
        parseRecipe(
          sierpinski({
            width: 100,
            height: 100,
            depth: 2,
            designs: { rotate: { basis: 'random' } }
          })
        )
      )
    ).toContain('layers.0.designs.rotate');
  });

  it('rejects depth that exceeds the 200k item budget', () => {
    const paths = issuePaths(() => parseRecipe(sierpinski({ width: 100, height: 100, depth: 12 })));
    expect(paths).toContain('layers.0.designs.layout.depth');
    expect(() => parseRecipe(sierpinski({ width: 100, height: 100, depth: 12 }))).toThrow(
      /3\^depth = 531441 exceeds 200000/
    );
    expect(() => parseRecipe(sierpinski({ width: 100, height: 100, depth: 11 }))).not.toThrow();
    expect(sierpinskiItemCount(11)).toBeLessThanOrEqual(ITEM_BUDGET);
  });
});

describe('sierpinski engine pinning', () => {
  it('engines before 2.15.0 reject sierpinski; the current engine stamps 2.15.0', () => {
    const recipe = parseRecipe(sierpinski({ width: 100, height: 100, depth: 2 }));
    for (const pin of ['1.5.0', '2.6.0', '2.14.0'] as const) {
      expect(() => generate(recipe, goldenSeed, pin)).toThrow(
        new RegExp(`engine ${pin.replaceAll('.', '\\.')} does not support layout sierpinski`)
      );
    }
    expect(generate(recipe, goldenSeed, '2.15.0').engineVersion).toBe('2.15.0');
    expect(generate(recipe, goldenSeed).engineVersion).toBe(ENGINE_VERSION);
  });
});

describe('sierpinski fixture goldens', () => {
  for (const name of fixtureNames) {
    it(`${name}: scene JSON and SVG goldens for seed golden on engine 2.15.0`, async () => {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, `${name}.json`), 'utf8')));
      const scene = generate(recipe, goldenSeed, '2.15.0');
      expect(scene.engineVersion).toBe('2.15.0');
      await expect(`${JSON.stringify(scene, null, 2)}\n`).toMatchFileSnapshot(
        join('__goldens__', 'v1', `${name}.scene.json`)
      );
      await expect(renderSvg(scene)).toMatchFileSnapshot(join('__goldens__', 'v1', `${name}.svg`));
    });
  }
});
