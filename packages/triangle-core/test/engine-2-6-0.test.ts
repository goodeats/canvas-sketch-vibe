import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ENGINE_VERSION,
  generate,
  isReleasedEngine,
  layerUsesWeightedPalettes,
  parseRecipe,
  renderSvg,
  type Scene
} from '../src/index.js';
import { engineSupportsStructuredLayouts } from '../src/recipe/parse-recipe.js';
import { usesSierpinski } from './layout-helpers.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';

interface LayoutOptions {
  layout?: Record<string, unknown>;
  size?: Record<string, unknown>;
  rotate?: Record<string, unknown>;
  fields?: unknown[];
}

function structuredRecipe(options: LayoutOptions = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    canvas: { width: 300, height: 200, background: '#101014' },
    layers: [
      {
        designs: {
          layout: options.layout ?? { style: 'grid', rows: 3, columns: 4 },
          size: options.size ?? { min: 2, max: 6, format: 'percent', basis: 'canvas-width' },
          palette: ['#ffffff', '#ff3b5c', '#06d6a0'],
          fill: { basis: 'palette-random' },
          stroke: { basis: 'none' },
          ...(options.rotate === undefined ? {} : { rotate: options.rotate }),
          ...(options.fields === undefined ? {} : { fields: options.fields })
        }
      }
    ]
  };
}

function parse(input: Record<string, unknown>) {
  return parseRecipe(input);
}

function positions(scene: Scene): Array<{ x: number; y: number }> {
  return scene.items.map(({ x, y }) => ({ x, y }));
}

function slotIndexes(scene: Scene): number[] {
  return scene.items.map((item) => {
    const match = /:I(\d+)$/.exec(item.id ?? '');
    if (match?.[1] === undefined) throw new Error(`unexpected item id ${item.id}`);
    return Number(match[1]);
  });
}

describe('engine 2.6.0 structured layouts and stable cell indices', () => {
  it('is a released pin (superseded as current by later minors)', () => {
    expect(isReleasedEngine('2.6.0')).toBe(true);
    expect(engineSupportsStructuredLayouts('2.6.0')).toBe(true);
    expect(engineSupportsStructuredLayouts('2.5.0')).toBe(false);
  });

  it('keeps grid cell centres identical across seeds when jitter is omitted', () => {
    const recipe = parse(structuredRecipe());
    const first = generate(recipe, 'seed-a');
    const second = generate(recipe, 'seed-b');
    expect(positions(first)).toEqual(positions(second));
    expect(slotIndexes(first)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(positions(first)).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 200, y: 0 },
      { x: 300, y: 0 },
      { x: 0, y: 100 },
      { x: 100, y: 100 },
      { x: 200, y: 100 },
      { x: 300, y: 100 },
      { x: 0, y: 200 },
      { x: 100, y: 200 },
      { x: 200, y: 200 },
      { x: 300, y: 200 }
    ]);
  });

  it('keeps tessellation cell centres identical across seeds at jitter 0', () => {
    const recipe = parse(structuredRecipe({ layout: { style: 'tessellate', columns: 4, jitter: 0 } }));
    const first = generate(recipe, 'seed-a');
    const second = generate(recipe, 'seed-b');
    expect(positions(first)).toEqual(positions(second));
    expect(slotIndexes(first)).toEqual(Array.from({ length: first.items.length }, (_v, i) => i));
    expect(first.items.length).toBeGreaterThan(8);
  });

  it('makes explicit jitter 0 byte-identical to an omitted jitter', () => {
    for (const layout of [
      { style: 'grid', rows: 3, columns: 4 },
      { style: 'tessellate', columns: 4 }
    ] as const) {
      const omitted = generate(parse(structuredRecipe({ layout })), goldenSeed);
      const zero = generate(parse(structuredRecipe({ layout: { ...layout, jitter: 0 } })), goldenSeed);
      expect(zero).toEqual(omitted);
      expect(renderSvg(zero)).toBe(renderSvg(omitted));
    }
  });

  it('blends grid positions deterministically toward a random layout', () => {
    const jittered = parse(structuredRecipe({ layout: { style: 'grid', rows: 3, columns: 4, jitter: 0.5 } }));
    const first = generate(jittered, goldenSeed);
    expect(generate(jittered, goldenSeed)).toEqual(first);
    expect(positions(generate(jittered, 'other'))).not.toEqual(positions(first));

    const zero = generate(
      parse(structuredRecipe({ layout: { style: 'grid', rows: 3, columns: 4 } })),
      goldenSeed
    );
    const fullyRandom = generate(
      parse(structuredRecipe({ layout: { style: 'random', count: 12 } })),
      goldenSeed
    );
    const blended = positions(first);
    expect(blended).toHaveLength(12);
    // Halfway between the stable cell centre and the seeded random point.
    expect(blended[0]!.x).toBeCloseTo(0 + 0.5 * (fullyRandom.items[0]!.x - 0), 9);
    expect(blended[0]!.y).toBeCloseTo(0 + 0.5 * (fullyRandom.items[0]!.y - 0), 9);
    expect(blended[5]!.x).toBeCloseTo(100 + 0.5 * (fullyRandom.items[5]!.x - 100), 9);
    expect(blended[5]!.y).toBeCloseTo(100 + 0.5 * (fullyRandom.items[5]!.y - 100), 9);
    // Every point stays inside the layer frame.
    expect(blended.every(({ x, y }) => x >= 0 && x <= 300 && y >= 0 && y <= 200)).toBe(true);
    expect(slotIndexes(first)).toEqual([...Array(12).keys()]);
    expect(positions(zero)).not.toEqual(blended);
  });

  it('reaches the random layout exactly at jitter 1', () => {
    const grid = generate(
      parse(structuredRecipe({ layout: { style: 'grid', rows: 3, columns: 4, jitter: 1 } })),
      goldenSeed
    );
    const random = generate(parse(structuredRecipe({ layout: { style: 'random', count: 12 } })), goldenSeed);
    expect(positions(grid)).toEqual(positions(random));
  });

  it('blends tessellation positions deterministically without moving size, rotation, or colours', () => {
    const plain = parse(structuredRecipe({ layout: { style: 'tessellate', columns: 4 } }));
    const jittered = parse(structuredRecipe({ layout: { style: 'tessellate', columns: 4, jitter: 0.4 } }));
    const base = generate(plain, goldenSeed);
    const moved = generate(jittered, goldenSeed);
    expect(generate(jittered, goldenSeed)).toEqual(moved);
    expect(positions(moved)).not.toEqual(positions(base));
    expect(positions(generate(jittered, 'other'))).not.toEqual(positions(moved));
    expect(moved.items).toHaveLength(base.items.length);
    for (const [index, item] of moved.items.entries()) {
      const reference = base.items[index]!;
      expect(item.id).toBe(reference.id);
      expect(item.size).toBe(reference.size);
      expect(item.rotation).toBe(reference.rotation);
      expect(item.fill).toBe(reference.fill);
      expect(item.stroke).toBe(reference.stroke);
      expect(item.lineWidth).toBe(reference.lineWidth);
    }
  });

  it('leaves size, rotation, and colours untouched for the same seed under grid jitter', () => {
    const plain = parse(structuredRecipe());
    const jittered = parse(structuredRecipe({ layout: { style: 'grid', rows: 3, columns: 4, jitter: 0.6 } }));
    const base = generate(plain, goldenSeed);
    const moved = generate(jittered, goldenSeed);
    expect(positions(moved)).not.toEqual(positions(base));
    for (const [index, item] of moved.items.entries()) {
      const reference = base.items[index]!;
      expect(item.size).toBe(reference.size);
      expect(item.rotation).toBe(reference.rotation);
      expect(item.fill).toBe(reference.fill);
    }
  });

  it('still applies fields under jitter', () => {
    const recipe = parse(
      structuredRecipe({
        layout: { style: 'grid', rows: 3, columns: 4, jitter: 0.5 },
        fields: [{ type: 'linear', target: 'size', range: { min: 10, max: 30 }, angle: 180 }]
      })
    );
    const scene = generate(recipe, goldenSeed);
    expect(scene.engineVersion).toBe(ENGINE_VERSION);
    expect(scene.items).toHaveLength(12);
    expect(positions(scene).every(({ y }) => y >= 0 && y <= 200)).toBe(true);
  });

  it('accepts jitter only between 0 and 1', () => {
    for (const jitter of [-0.1, 1.1]) {
      expect(() =>
        parse(structuredRecipe({ layout: { style: 'grid', rows: 2, columns: 2, jitter } }))
      ).toThrow(/jitter/);
    }
    expect(() =>
      parse(structuredRecipe({ layout: { style: 'grid', rows: 2, columns: 2, jitter: 0 } }))
    ).not.toThrow();
    expect(() =>
      parse(structuredRecipe({ layout: { style: 'grid', rows: 2, columns: 2, jitter: 1 } }))
    ).not.toThrow();
  });

  it('rejects jitter on every released pin before 2.6.0', () => {
    const recipe = parse(structuredRecipe({ layout: { style: 'grid', rows: 3, columns: 4, jitter: 0.5 } }));
    for (const pin of ['1.0.0', '1.5.0', '2.0.0', '2.1.0', '2.2.0', '2.4.0', '2.5.0']) {
      expect(() => generate(recipe, goldenSeed, pin)).toThrow(/requires engine 2\.6\.0/);
    }
    expect(() => generate(recipe, goldenSeed, '2.6.0')).not.toThrow();
  });

  it('still rejects fields on pins before 2.5.0 with jitter present too', () => {
    const recipe = parse(
      structuredRecipe({
        layout: { style: 'grid', rows: 3, columns: 4, jitter: 0.5 },
        fields: [{ type: 'linear', target: 'size', range: { min: 10, max: 30 }, angle: 180 }]
      })
    );
    expect(() => generate(recipe, goldenSeed, '2.4.0')).toThrow(/requires engine 2\.5\.0/);
  });
});

describe('engine 2.6.0 without jitter is byte-identical to 2.5.0', () => {
  const fixtures = readdirSync(recipesRoot)
    .filter((file) => file.endsWith('.json'))
    .map((file) => ({ file, input: JSON.parse(readFileSync(join(recipesRoot, file), 'utf8')) }));

  it('renders every jitter-free fixture with the same scene JSON and SVG', () => {
    let checked = 0;
    for (const { file, input } of fixtures) {
      const recipe = parseRecipe(input);
      if (usesSierpinski(recipe)) continue;
      const hasJitter = recipe.layers.some(
        (layer) => 'jitter' in layer.designs.layout && layer.designs.layout.jitter !== undefined
      );
      if (hasJitter) continue;
      const hasTessellateAngle = recipe.layers.some(
        (layer) =>
          layer.designs.layout.style === 'tessellate' &&
          'angle' in layer.designs.layout &&
          layer.designs.layout.angle !== undefined
      );
      if (hasTessellateAngle) continue;
      // PAT-251 layer transform.rotate fixtures require engine 2.10.0.
      if (recipe.layers.some((layer) => layer.transform?.rotate !== undefined)) continue;
      // PAT-262 paint-list fixtures require engine 2.11.0.
      if (
        recipe.layers.some(
          (layer) =>
            layer.designs.fills !== undefined ||
            layer.designs.strokes !== undefined ||
            layer.designs.layouts !== undefined ||
            layer.designs.sizes !== undefined ||
            layer.designs.palettes !== undefined ||
            layer.designs.rotates !== undefined ||
            layer.designs.lines !== undefined ||
            layer.designs.tones !== undefined ||
            layer.designs.placements !== undefined ||
            layer.designs.images !== undefined ||
            layerUsesWeightedPalettes(layer)
        )
      ) {
        continue;
      }
      const oldScene = generate(recipe, goldenSeed, '2.5.0');
      const newScene = generate(recipe, goldenSeed, '2.6.0');
      expect({ ...newScene, engineVersion: '2.5.0' }, file).toEqual(oldScene);
      expect(renderSvg(newScene), file).toBe(renderSvg(oldScene));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('matches 2.5.0 exactly for a grid and a tessellation recipe without jitter', () => {
    for (const layout of [
      { style: 'grid', rows: 3, columns: 4 },
      { style: 'tessellate', columns: 4 }
    ] as const) {
      const recipe = parse(structuredRecipe({ layout }));
      const oldScene = generate(recipe, 'keep', '2.5.0');
      const newScene = generate(recipe, 'keep', '2.6.0');
      expect({ ...newScene, engineVersion: '2.5.0' }).toEqual(oldScene);
      expect(renderSvg(newScene)).toBe(renderSvg(oldScene));
    }
  });
});
