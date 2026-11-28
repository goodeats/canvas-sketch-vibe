import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateFieldV2_5_0 } from '../src/engines/field-v2-5-0.js';
import { createStream } from '../src/engines/rng-v2-5-0.js';
import {
  ENGINE_VERSION,
  generate,
  isReleasedEngine,
  parseRecipe,
  renderSvg,
  type Scene
} from '../src/index.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';

interface GridOptions {
  size?: Record<string, unknown>;
  fields?: unknown[];
  layout?: Record<string, unknown>;
  stroke?: Record<string, unknown>;
}

function gridRecipe(options: GridOptions = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    canvas: { width: 100, height: 100, background: '#101014' },
    layers: [
      {
        designs: {
          layout: options.layout ?? { style: 'grid', rows: 3, columns: 3 },
          size: options.size ?? { min: 10, max: 30, format: 'percent', basis: 'canvas-width' },
          palette: ['#ffffff'],
          fill: { basis: 'defined', color: '#ffffff' },
          stroke: options.stroke ?? { basis: 'none' },
          rotate: { basis: 'defined', value: 0 },
          ...(options.fields === undefined ? {} : { fields: options.fields })
        }
      }
    ]
  };
}

function parse(input: Record<string, unknown>) {
  return parseRecipe(input);
}

function sizes(scene: Scene): number[] {
  return scene.items.map((item) => item.size);
}

function rotations(scene: Scene): number[] {
  return scene.items.map((item) => item.rotation);
}

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

describe('engine 2.5.0 fields → size and rotation', () => {
  it('is a released pin and the current engine', () => {
    expect(ENGINE_VERSION).toBe('2.5.0');
    expect(isReleasedEngine('2.5.0')).toBe(true);
  });

  it('drives size from a linear field across the existing size min/max', () => {
    const recipe = parse(
      gridRecipe({
        fields: [{ type: 'linear', target: 'size', range: { min: 10, max: 30 }, angle: 180 }]
      })
    );
    const scene = generate(recipe, goldenSeed);
    expect(scene.engineVersion).toBe('2.5.0');
    // angle 180 ramps down the canvas: top row 10, middle 20, bottom 30.
    expect(sizes(scene).map((size) => Math.round(size * 1e6) / 1e6)).toEqual([
      10, 10, 10, 20, 20, 20, 30, 30, 30
    ]);
    expect(generate(recipe, goldenSeed)).toEqual(scene);
  });

  it('lets every field type drive size, deterministically and inside the size range', () => {
    const fields = [
      { type: 'noise', target: 'size', range: { min: 5, max: 50 }, scale: 2, octaves: 3 },
      { type: 'radial', target: 'size', range: { min: 5, max: 50 } },
      { type: 'linear', target: 'size', range: { min: 5, max: 50 }, angle: 90 },
      { type: 'wave', target: 'size', range: { min: 5, max: 50 }, angle: 0 }
    ];
    for (const field of fields) {
      const recipe = parse(gridRecipe({ size: { min: 5, max: 50 }, fields: [field] }));
      const first = generate(recipe, goldenSeed);
      const second = generate(recipe, goldenSeed);
      expect(sizes(first)).toEqual(sizes(second));
      expect(new Set(sizes(first)).size).toBeGreaterThan(1);
      expect(sizes(first).every((size) => size >= 5 && size <= 50)).toBe(true);
    }
  });

  it('clamps a field that ranges outside the declared size min/max', () => {
    const recipe = parse(
      gridRecipe({
        fields: [{ type: 'linear', target: 'size', range: { min: -100, max: 200 }, angle: 180 }]
      })
    );
    const scene = generate(recipe, goldenSeed);
    expect(sizes(scene)).toEqual([10, 10, 10, 30, 30, 30, 30, 30, 30]);
    expect(sizes(scene).every((size) => size >= 10 && size <= 30)).toBe(true);
  });

  it('keeps geometric fields seed-independent and noise seed-dependent', () => {
    const linear = parse(
      gridRecipe({ fields: [{ type: 'linear', target: 'size', range: { min: 10, max: 30 }, angle: 180 }] })
    );
    expect(sizes(generate(linear, 'one'))).toEqual(sizes(generate(linear, 'two')));

    const noise = parse(
      gridRecipe({
        fields: [{ type: 'noise', target: 'size', range: { min: 10, max: 30 }, scale: 2, octaves: 2 }]
      })
    );
    expect(sizes(generate(noise, 'one'))).not.toEqual(sizes(generate(noise, 'two')));
  });

  it('takes one salt per field from seed:layerN:field for noise sampling', () => {
    const field = { type: 'noise', target: 'size', range: { min: 10, max: 30 }, scale: 2, octaves: 2 };
    const recipe = parse(gridRecipe({ fields: [field] }));
    const scene = generate(recipe, goldenSeed);
    const salt = createStream(goldenSeed, 0, 'field').float();
    const expected = evaluateFieldV2_5_0(
      parse(gridRecipe({ fields: [field] })).layers[0]!.designs.fields![0]!,
      0,
      0,
      `${goldenSeed}:0:${salt}`
    );
    expect(scene.items[0]!.size).toBeCloseTo(expected, 12);
  });

  it('leaves positions, rotations, and fills on their own streams when size is field-driven', () => {
    const plain = parse(gridRecipe());
    const fielded = parse(
      gridRecipe({ fields: [{ type: 'linear', target: 'size', range: { min: 10, max: 30 }, angle: 180 }] })
    );
    const composition = (scene: Scene) =>
      scene.items.map(({ x, y, rotation, fill }) => ({ x, y, rotation, fill }));
    expect(composition(generate(fielded, goldenSeed))).toEqual(composition(generate(plain, goldenSeed)));
    expect(sizes(generate(fielded, goldenSeed))).not.toEqual(sizes(generate(plain, goldenSeed)));
  });

  it('lets a locked size trait override a size field', () => {
    const unfielded = parse(gridRecipe({ size: { min: 10, max: 30 } }));
    const baseScene = generate(unfielded, 'base-seed');
    const locked = parse({
      ...gridRecipe({
        size: { min: 10, max: 30 },
        fields: [{ type: 'linear', target: 'size', range: { min: 1, max: 2 }, angle: 180 }]
      }),
      base: { scene: baseScene, lock: ['size'] }
    });
    const scene = generate(locked, 'new-seed');
    expect(sizes(scene)).toEqual(sizes(baseScene));
  });

  it('drives rotation from a linear field as absolute degrees', () => {
    const recipe = parse(
      gridRecipe({
        fields: [{ type: 'linear', target: 'rotation', range: { min: 0, max: 180 }, angle: 180 }]
      })
    );
    const scene = generate(recipe, goldenSeed);
    expect(scene.engineVersion).toBe('2.5.0');
    // Field output is the angle in degrees clockwise from up: top row 0,
    // middle row 90, bottom row 180. The rotate draw is replaced, not offset.
    expect(rotations(scene).map(round)).toEqual([0, 0, 0, 90, 90, 90, 180, 180, 180]);
    expect(generate(recipe, goldenSeed)).toEqual(scene);
  });

  it('lets every field type drive rotation, deterministically and inside the field range', () => {
    const fields = [
      { type: 'noise', target: 'rotation', range: { min: -180, max: 180 }, scale: 2, octaves: 3 },
      { type: 'radial', target: 'rotation', range: { min: -180, max: 180 } },
      { type: 'linear', target: 'rotation', range: { min: -180, max: 180 }, angle: 90 },
      { type: 'wave', target: 'rotation', range: { min: -180, max: 180 }, angle: 0 }
    ];
    for (const field of fields) {
      const recipe = parse(gridRecipe({ fields: [field] }));
      const first = generate(recipe, goldenSeed);
      const second = generate(recipe, goldenSeed);
      expect(rotations(first)).toEqual(rotations(second));
      expect(new Set(rotations(first)).size).toBeGreaterThan(1);
      expect(rotations(first).every((rotation) => rotation >= -180 && rotation <= 180)).toBe(true);
    }
  });

  it('takes one salt per field from seed:layerN:field for noise rotation sampling', () => {
    const field = { type: 'noise', target: 'rotation', range: { min: 0, max: 360 }, scale: 2, octaves: 2 };
    const recipe = parse(gridRecipe({ fields: [field] }));
    const scene = generate(recipe, goldenSeed);
    const salt = createStream(goldenSeed, 0, 'field').float();
    const expected = evaluateFieldV2_5_0(
      parse(gridRecipe({ fields: [field] })).layers[0]!.designs.fields![0]!,
      0,
      0,
      `${goldenSeed}:0:${salt}`
    );
    expect(scene.items[0]!.rotation).toBeCloseTo(expected, 12);
  });

  it('leaves positions, sizes, and fills on their own streams when rotation is field-driven', () => {
    const plain = parse(gridRecipe());
    const fielded = parse(
      gridRecipe({
        fields: [{ type: 'linear', target: 'rotation', range: { min: 0, max: 180 }, angle: 180 }]
      })
    );
    const composition = (scene: Scene) => scene.items.map(({ x, y, size, fill }) => ({ x, y, size, fill }));
    expect(composition(generate(fielded, goldenSeed))).toEqual(composition(generate(plain, goldenSeed)));
    expect(rotations(generate(fielded, goldenSeed))).not.toEqual(rotations(generate(plain, goldenSeed)));
  });

  it('lets a locked rotation trait override a rotation field', () => {
    const unfielded = parse(gridRecipe());
    const baseScene = generate(unfielded, 'base-seed');
    const locked = parse({
      ...gridRecipe({
        fields: [{ type: 'linear', target: 'rotation', range: { min: 1, max: 2 }, angle: 180 }]
      }),
      base: { scene: baseScene, lock: ['rotation'] }
    });
    const scene = generate(locked, 'new-seed');
    expect(rotations(scene)).toEqual(rotations(baseScene));
  });

  it('applies size and rotation fields together on independent targets', () => {
    const recipe = parse(
      gridRecipe({
        size: { min: 10, max: 30 },
        fields: [
          { type: 'linear', target: 'size', range: { min: 10, max: 30 }, angle: 180 },
          { type: 'linear', target: 'rotation', range: { min: 0, max: 180 }, angle: 180 }
        ]
      })
    );
    const scene = generate(recipe, goldenSeed);
    expect(sizes(scene).map(round)).toEqual([10, 10, 10, 20, 20, 20, 30, 30, 30]);
    expect(rotations(scene).map(round)).toEqual([0, 0, 0, 90, 90, 90, 180, 180, 180]);
  });

  it('keeps recipes with only size fields byte-identical when rotation is not targeted', () => {
    const sizeOnly = parse(
      gridRecipe({
        fields: [{ type: 'linear', target: 'size', range: { min: 10, max: 30 }, angle: 180 }]
      })
    );
    const plain = parse(gridRecipe());
    expect(rotations(generate(sizeOnly, goldenSeed))).toEqual(rotations(generate(plain, goldenSeed)));
  });

  it('accepts colour and density targets but ignores them in this engine', () => {
    const plain = parse(gridRecipe());
    const ignored = parse(
      gridRecipe({
        fields: [
          { type: 'radial', target: 'colour', range: { min: 0, max: 1 } },
          { type: 'wave', target: 'density', range: { min: 0, max: 1 }, angle: 90 }
        ]
      })
    );
    expect(generate(ignored, goldenSeed)).toEqual(generate(plain, goldenSeed));
  });

  it('ignores size fields under tessellate, which already fixes every side', () => {
    const plain = parse(
      gridRecipe({ layout: { style: 'tessellate', columns: 4 }, size: { min: 10, max: 30 } })
    );
    const fielded = parse(
      gridRecipe({
        layout: { style: 'tessellate', columns: 4 },
        size: { min: 10, max: 30 },
        fields: [{ type: 'linear', target: 'size', range: { min: 10, max: 30 }, angle: 180 }]
      })
    );
    expect(generate(fielded, goldenSeed)).toEqual(generate(plain, goldenSeed));
  });

  it('ignores rotation fields under tessellate, which already fixes rotation', () => {
    const plain = parse(
      gridRecipe({ layout: { style: 'tessellate', columns: 4 }, size: { min: 10, max: 30 } })
    );
    const fielded = parse(
      gridRecipe({
        layout: { style: 'tessellate', columns: 4 },
        size: { min: 10, max: 30 },
        fields: [{ type: 'linear', target: 'rotation', range: { min: 0, max: 180 }, angle: 180 }]
      })
    );
    expect(generate(fielded, goldenSeed)).toEqual(generate(plain, goldenSeed));
  });

  it('still rejects fields on every released pin before 2.5.0', () => {
    const recipe = parse(
      gridRecipe({
        fields: [{ type: 'linear', target: 'size', range: { min: 10, max: 30 }, angle: 180 }]
      })
    );
    for (const pin of ['1.0.0', '1.6.0', '1.7.0', '2.0.0', '2.1.0', '2.2.0', '2.3.0', '2.4.0']) {
      expect(() => generate(recipe, goldenSeed, pin)).toThrow(/requires engine 2\.5\.0/);
    }
  });
});

describe('engine 2.5.0 without fields is byte-identical to 2.4.0', () => {
  const fixtures = readdirSync(recipesRoot)
    .filter((file) => file.endsWith('.json'))
    .map((file) => ({ file, input: JSON.parse(readFileSync(join(recipesRoot, file), 'utf8')) }));

  it('renders every field-free fixture with the same scene JSON and SVG', () => {
    let checked = 0;
    for (const { file, input } of fixtures) {
      const recipe = parseRecipe(input);
      if (recipe.layers.some((layer) => layer.designs.fields !== undefined)) continue;
      const oldScene = generate(recipe, goldenSeed, '2.4.0');
      const newScene = generate(recipe, goldenSeed, '2.5.0');
      expect({ ...newScene, engineVersion: '2.4.0' }, file).toEqual(oldScene);
      expect(renderSvg(newScene), file).toBe(renderSvg(oldScene));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('matches 2.4.0 exactly when a fields array is absent', () => {
    const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, 'green-field.json'), 'utf8')));
    const oldScene = generate(recipe, 'keep', '2.4.0');
    const newScene = generate(recipe, 'keep', '2.5.0');
    expect({ ...newScene, engineVersion: '2.4.0' }).toEqual(oldScene);
    expect(renderSvg(newScene)).toBe(renderSvg(oldScene));
  });
});
