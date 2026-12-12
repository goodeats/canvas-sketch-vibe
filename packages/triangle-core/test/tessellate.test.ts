import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  assertItemBudget,
  ENGINE_VERSION,
  generate,
  ITEM_BUDGET,
  parseRecipe,
  RecipeError,
  recipeV1,
  renderSvg
} from '../src/index.js';
import { layerItemCount } from '../src/recipe/parse-recipe.js';
import type { SceneItem } from '../src/scene.js';
import { artwork } from './artwork.js';
import { quadrant2x2Uri } from './png-uri.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';
const fixtureNames = ['tessellate-palette-random', 'tessellate-palette-loop', 'tessellate-grout'] as const;

function tessellate(input: {
  width: number;
  height: number;
  columns: number;
  frame?: { x: number; y: number; width: number; height: number; format?: 'percent' | 'pixel' };
  designs?: Record<string, unknown>;
}) {
  return {
    schemaVersion: 1,
    canvas: { width: input.width, height: input.height, background: '#101014' },
    layers: [
      {
        ...(input.frame === undefined ? {} : { frame: input.frame }),
        designs: {
          layout: { style: 'tessellate', columns: input.columns },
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

describe('tessellate layout geometry (engine 1.5.0)', () => {
  it('adjacent up/down triangles share edges on a 4-column canvas', () => {
    const recipe = parseRecipe(tessellate({ width: 400, height: 300, columns: 4 }));
    const scene = generate(recipe, goldenSeed);
    const side = (2 * 400) / 4;
    const rowHeight = (side * Math.sqrt(3)) / 2;
    const rows = Math.ceil(300 / rowHeight);
    expect(rows).toBe(2);
    expect(scene.items).toHaveLength(5 * rows);

    const at = (row: number, column: number) => must(scene.items[row * 5 + column]);
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column <= 4; column += 1) {
        const item = at(row, column);
        const up = (row + column) % 2 === 0;
        expect(item.size).toBe(side);
        expect(item.rotation).toBe(up ? 0 : 180);
        expect(item.x).toBeCloseTo((column * side) / 2, 9);
        expect(item.y).toBeCloseTo(row * rowHeight + (up ? (2 * rowHeight) / 3 : rowHeight / 3), 9);
        if (column < 4) expect(sharedVertexCount(item, at(row, column + 1))).toBe(2);
        if (up && row + 1 < rows) expect(sharedVertexCount(item, at(row + 1, column))).toBe(2);
      }
    }
  });

  it('covers the whole canvas: edge tiles reach past x = 0, x = W, and y = H', () => {
    const scene = generate(parseRecipe(tessellate({ width: 1000, height: 1000, columns: 10 })), goldenSeed);
    expect(scene.items).toHaveLength(66);
    const points = scene.items.flatMap(vertices);
    expect(Math.min(...points.map(([x]) => x))).toBeLessThanOrEqual(0);
    expect(Math.max(...points.map(([x]) => x))).toBeGreaterThanOrEqual(1000);
    expect(Math.min(...points.map(([, y]) => y))).toBeCloseTo(0, 9);
    expect(Math.max(...points.map(([, y]) => y))).toBeGreaterThanOrEqual(1000);
  });

  it('emits exactly (columns + 1) × rows items in row-major order, matching validation', () => {
    for (const [width, height, columns] of [
      [1000, 1000, 10],
      [1200, 800, 24],
      [301, 997, 7],
      [50, 2000, 2]
    ] as const) {
      const recipe = parseRecipe(tessellate({ width, height, columns }));
      const scene = generate(recipe, goldenSeed);
      expect(scene.items).toHaveLength(layerItemCount(recipe.canvas, must(recipe.layers[0])));
      const rows = scene.items.length / (columns + 1);
      expect(Number.isInteger(rows)).toBe(true);
      for (let index = 1; index < scene.items.length; index += 1) {
        const previous = must(scene.items[index - 1]);
        const item = must(scene.items[index]);
        if (index % (columns + 1) === 0) expect(item.x).toBeLessThan(previous.x);
        else expect(item.x).toBeGreaterThan(previous.x);
      }
    }
  });

  it('ignores size: two different size designs give identical scenes', () => {
    const small = parseRecipe(tessellate({ width: 600, height: 400, columns: 8 }));
    const large = parseRecipe(
      tessellate({
        width: 600,
        height: 400,
        columns: 8,
        designs: { size: { min: 40, max: 90, format: 'pixel' } }
      })
    );
    expect(must(large.layers[0]).designs.size).not.toEqual(must(small.layers[0]).designs.size);
    expect(generate(large, 'any-seed')).toEqual(generate(small, 'any-seed'));
  });

  it('makes no position draws: a new seed only moves palette-random fills', () => {
    const recipe = parseRecipe(tessellate({ width: 600, height: 400, columns: 8 }));
    const geometry = (seed: string) =>
      generate(recipe, seed).items.map(({ x, y, size, rotation }) => ({ x, y, size, rotation }));
    expect(geometry('one')).toEqual(geometry('two'));
    expect(generate(recipe, 'one').items.map((item) => item.fill)).not.toEqual(
      generate(recipe, 'two').items.map((item) => item.fill)
    );
  });

  it('stroke-fit still applies, so an outline shrinks each tile and leaves grout', () => {
    const recipe = parseRecipe(
      tessellate({
        width: 400,
        height: 300,
        columns: 4,
        designs: { stroke: { basis: 'defined', color: '#000000' }, line: { width: 4 } }
      })
    );
    const scene = generate(recipe, goldenSeed);
    const side = (2 * 400) / 4;
    const shrink = 4 / 2 + 2 * 4 * (0.5 / Math.cos(Math.PI / 6));
    for (const item of scene.items) {
      expect(item.lineWidth).toBe(4);
      expect(item.size).toBeCloseTo(side - shrink, 9);
    }
  });

  it('palette-loop runs row-major across the lattice', () => {
    const recipe = parseRecipe(
      tessellate({ width: 400, height: 300, columns: 4, designs: { fill: { basis: 'palette-loop' } } })
    );
    const palette = must(recipe.layers[0]).designs.palette;
    const scene = generate(recipe, goldenSeed);
    expect(scene.items.map((item) => item.fill)).toEqual(
      scene.items.map((_, index) => palette[index % palette.length])
    );
  });
});

describe('tessellate validation', () => {
  it('accepts omitted rotate, {basis:"defined", value:0}, and compass N', () => {
    expect(() => parseRecipe(tessellate({ width: 100, height: 100, columns: 4 }))).not.toThrow();
    expect(() =>
      parseRecipe(
        tessellate({
          width: 100,
          height: 100,
          columns: 4,
          designs: { rotate: { basis: 'defined', value: 0 } }
        })
      )
    ).not.toThrow();
    expect(() =>
      parseRecipe(
        tessellate({
          width: 100,
          height: 100,
          columns: 4,
          designs: { rotate: { basis: 'defined', value: 'N' } }
        })
      )
    ).not.toThrow();
  });

  it('rejects every other rotate design at layers[0].designs.rotate', () => {
    for (const rotate of [
      { basis: 'defined', value: 90 },
      { basis: 'defined', value: 'NE' },
      { basis: 'random' },
      { basis: 'random', min: 0, max: 0 },
      { basis: 'values-random', values: [0] },
      { basis: 'values-loop', values: [0, 180] },
      { basis: 'values-loop-reverse', values: [0] }
    ]) {
      const paths = issuePaths(() =>
        parseRecipe(tessellate({ width: 100, height: 100, columns: 4, designs: { rotate } }))
      );
      expect(paths, JSON.stringify(rotate)).toContain('layers.0.designs.rotate');
    }
  });

  it('keeps columns in 2..1000', () => {
    for (const columns of [1, 1001, 2.5]) {
      expect(issuePaths(() => parseRecipe(tessellate({ width: 100, height: 100, columns })))).toContain(
        'layers.0.designs.layout.columns'
      );
    }
    expect(() => parseRecipe(tessellate({ width: 100, height: 100, columns: 2 }))).not.toThrow();
    expect(() => parseRecipe(tessellate({ width: 10_000, height: 100, columns: 1000 }))).not.toThrow();
  });

  it('caps one layer at 200000 items and names layout.columns', () => {
    // s = 40, h ≈ 34.64, rows = 578: 1001 × 578 = 578578
    const paths = issuePaths(() => parseRecipe(tessellate({ width: 20_000, height: 20_000, columns: 1000 })));
    expect(paths).toEqual(['layers.0.designs.layout.columns']);
    expect(() => parseRecipe(tessellate({ width: 20_000, height: 20_000, columns: 1000 }))).toThrow(
      /578578 exceeds 200000/
    );
    // A tall, thin canvas explodes the row count even with few columns.
    expect(issuePaths(() => parseRecipe(tessellate({ width: 1, height: 20_000, columns: 1000 })))).toEqual([
      'layers.0.designs.layout.columns'
    ]);

    // s = 4, h ≈ 3.46, rows = 289: 501 × 289 = 144789 fits.
    const fits = parseRecipe(tessellate({ width: 1000, height: 1000, columns: 500 }));
    expect(layerItemCount(fits.canvas, must(fits.layers[0]))).toBe(144_789);
    expect(generate(fits, goldenSeed).items).toHaveLength(144_789);
  });

  it('counts tessellate layers in the cross-layer 200k budget', () => {
    const single = tessellate({ width: 1000, height: 1000, columns: 500 });
    const doubled = parseRecipe({ ...single, layers: [single.layers[0], single.layers[0]] });
    expect(2 * 144_789).toBeGreaterThan(ITEM_BUDGET);
    expect(() => assertItemBudget(doubled)).toThrow(RecipeError);
    expect(() => generate(doubled, goldenSeed)).toThrow(/exceeds 200000 at layer 1/);
  });

  it('describes the ignored size and fixed rotation in the advertised JSON Schema', () => {
    const schema = JSON.stringify(z.toJSONSchema(recipeV1, { io: 'input' }));
    expect(schema).toContain('ignored under layout \\"tessellate\\"');
    expect(schema).toContain('compass \\"N\\" is accepted as 0');
  });
});

describe('tessellate in a layout frame', () => {
  it('fills the pixel frame instead of the canvas', () => {
    const frame = { x: 100, y: 50, width: 200, height: 100, format: 'pixel' as const };
    const scene = generate(
      parseRecipe(tessellate({ width: 400, height: 300, columns: 4, frame })),
      goldenSeed
    );
    const side = (2 * 200) / 4;
    const rowHeight = (side * Math.sqrt(3)) / 2;
    const rows = Math.ceil(100 / rowHeight);
    expect(rows).toBe(2);
    expect(scene.items).toHaveLength(5 * rows);
    expect(scene.items.every((item) => item.size === side)).toBe(true);
    expect(scene.items[0]).toMatchObject({ x: 100, rotation: 0 });
    expect(must(scene.items[0]).y).toBeCloseTo(50 + (2 * rowHeight) / 3, 9);
    expect(scene.items[4]).toMatchObject({ x: 300, rotation: 0 });
    expect(must(scene.items[5]).y).toBeCloseTo(50 + rowHeight + rowHeight / 3, 9);
    expect(Math.min(...scene.items.map((item) => item.x))).toBe(100);
    expect(Math.max(...scene.items.map((item) => item.x))).toBe(300);
  });

  it('a percent frame matches the equivalent pixel frame', () => {
    const percent = parseRecipe(
      tessellate({
        width: 400,
        height: 300,
        columns: 4,
        frame: { x: 25, y: 50 / 3, width: 50, height: 100 / 3 }
      })
    );
    const pixel = parseRecipe(
      tessellate({
        width: 400,
        height: 300,
        columns: 4,
        frame: { x: 100, y: 50, width: 200, height: 100, format: 'pixel' }
      })
    );
    const a = generate(percent, goldenSeed).items;
    const b = generate(pixel, goldenSeed).items;
    expect(a).toHaveLength(b.length);
    for (let index = 0; index < a.length; index += 1) {
      expect(must(a[index]).x).toBeCloseTo(must(b[index]).x, 9);
      expect(must(a[index]).y).toBeCloseTo(must(b[index]).y, 9);
      expect(must(a[index]).size).toBeCloseTo(must(b[index]).size, 9);
    }
  });

  it('frame size, not canvas size, sets the count cap', () => {
    const frame = { x: 0, y: 0, width: 1000, height: 1000 };
    const paths = issuePaths(() =>
      parseRecipe(tessellate({ width: 2000, height: 2000, columns: 1000, frame }))
    );
    expect(paths).toEqual(['layers.0.designs.layout.columns']);
  });

  it('pixel basis still maps the image over the full canvas, not the frame', () => {
    const scene = generate(
      parseRecipe(
        tessellate({
          width: 100,
          height: 100,
          columns: 2,
          frame: { x: 60, y: 60, width: 40, height: 40, format: 'pixel' },
          designs: {
            fill: { basis: 'pixel' },
            image: { source: { type: 'data-uri', uri: quadrant2x2Uri }, fit: 'fill' }
          }
        })
      ),
      goldenSeed
    );
    expect(scene.items.length).toBeGreaterThan(2);
    expect(scene.items.every((item) => item.fill === '#ffffff')).toBe(true);
  });
});

describe('tessellate engine pinning', () => {
  it('engines before 1.5.0 reject tessellate; the current engine stamps its own version', () => {
    const recipe = parseRecipe(tessellate({ width: 100, height: 100, columns: 4 }));
    for (const pin of ['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0']) {
      expect(() => generate(recipe, goldenSeed, pin)).toThrow(
        new RegExp(`engine ${pin.replaceAll('.', '\\.')} does not support layout tessellate`)
      );
    }
    expect(generate(recipe, goldenSeed, '1.5.0').engineVersion).toBe('1.5.0');
    expect(generate(recipe, goldenSeed).engineVersion).toBe('2.11.0');
    expect(ENGINE_VERSION).toBe('2.11.0');
  });
});

describe('tessellate fixture goldens', () => {
  for (const name of fixtureNames) {
    it(`${name}: scene JSON and SVG goldens for seed golden on engine 1.5.0`, async () => {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, `${name}.json`), 'utf8')));
      const scene = generate(recipe, goldenSeed, '1.5.0');
      expect(scene.engineVersion).toBe('1.5.0');
      await expect(`${JSON.stringify(scene, null, 2)}\n`).toMatchFileSnapshot(
        join('__goldens__', 'v1', `${name}.scene.json`)
      );
      await expect(renderSvg(scene)).toMatchFileSnapshot(join('__goldens__', 'v1', `${name}.svg`));
    });
  }

  it('grout stays byte-identical on the current engine; stroke-less tiles gain the 2.7.0 hairline', () => {
    for (const name of fixtureNames) {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, `${name}.json`), 'utf8')));
      const historical = generate(recipe, goldenSeed, '1.5.0');
      const current = generate(recipe, goldenSeed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      if (name === 'tessellate-grout') {
        expect(artwork(current)).toEqual(artwork(historical));
        expect(renderSvg(current)).toBe(renderSvg(historical));
      } else {
        expect(artwork(current)).not.toEqual(artwork(historical));
        expect(current.items.every((item) => item.stroke === item.fill && item.lineWidth === 0.5)).toBe(true);
        expect(current.items.map((item) => item.size)).toEqual(historical.items.map((item) => item.size));
      }
    }
  });

  it('the grout fixture leaves a gap between tiles; the others tile gap-free with a seam hairline', () => {
    for (const name of fixtureNames) {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, `${name}.json`), 'utf8')));
      const side =
        (2 * recipe.canvas.width) / (must(recipe.layers[0]).designs.layout as { columns: number }).columns;
      const items = generate(recipe, goldenSeed).items;
      if (name === 'tessellate-grout') {
        expect(items.every((item) => item.stroke === '#1b1b1f' && item.size < side)).toBe(true);
      } else {
        expect(
          items.every((item) => item.stroke === item.fill && item.lineWidth === 0.5 && item.size === side)
        ).toBe(true);
      }
    }
  });
});
