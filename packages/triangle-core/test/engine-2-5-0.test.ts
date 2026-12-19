import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateFieldV2_5_0 } from '../src/engines/field-v2-5-0.js';
import { createStream } from '../src/engines/rng-v2-5-0.js';
import {
  ENGINE_VERSION,
  generate,
  isReleasedEngine,
  layerUsesWeightedPalettes,
  parseRecipe,
  renderSvg,
  type Scene
} from '../src/index.js';
import { applyToneHex } from '../src/tone.js';
import { usesSierpinski } from './layout-helpers.js';
import { quadrant2x2Uri } from './png-uri.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';

interface GridOptions {
  size?: Record<string, unknown>;
  fields?: unknown[];
  layout?: Record<string, unknown>;
  stroke?: Record<string, unknown>;
  fill?: Record<string, unknown>;
  image?: Record<string, unknown>;
  placement?: Record<string, unknown>;
  rotate?: Record<string, unknown>;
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
          fill: options.fill ?? { basis: 'defined', color: '#ffffff' },
          stroke: options.stroke ?? { basis: 'none' },
          rotate: options.rotate ?? { basis: 'defined', value: 0 },
          ...(options.image === undefined ? {} : { image: options.image }),
          ...(options.placement === undefined ? {} : { placement: options.placement }),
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

function fills(scene: Scene): Array<string | null> {
  return scene.items.map((item) => item.fill);
}

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

/** Generation index encoded in a scene item id (`${seed}:L${layer}:I${index}`). */
function itemIndex(item: Scene['items'][number]): number {
  const match = /:I(\d+)$/.exec(item.id ?? '');
  if (match?.[1] === undefined) throw new Error(`unexpected item id ${item.id}`);
  return Number(match[1]);
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Replays the `seed:layerN:field` stream for a layer with density: one salt per
 * field first, then one draw per generation slot.
 */
function densityDraws(seed: string, layerIndex: number, fieldCount: number, slots: number): number[] {
  const stream = createStream(seed, layerIndex, 'field');
  for (let index = 0; index < fieldCount; index += 1) stream.float();
  return Array.from({ length: slots }, () => stream.float());
}

describe('engine 2.5.0 fields → size, rotation, colour, and density', () => {
  it('is a released pin and generates through the current engine default', () => {
    expect(isReleasedEngine('2.5.0')).toBe(true);
  });

  it('drives size from a linear field across the existing size min/max', () => {
    const recipe = parse(
      gridRecipe({
        fields: [{ type: 'linear', target: 'size', range: { min: 10, max: 30 }, angle: 180 }]
      })
    );
    const scene = generate(recipe, goldenSeed);
    expect(scene.engineVersion).toBe(ENGINE_VERSION);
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
    expect(scene.engineVersion).toBe(ENGINE_VERSION);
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

  it('shifts fill lightness from a linear colour field through tone’s OKLCH mapping', () => {
    const base = '#3366cc';
    const recipe = parse(
      gridRecipe({
        fill: { basis: 'defined', color: base },
        fields: [{ type: 'linear', target: 'colour', range: { min: -0.4, max: 0.4 }, angle: 180 }]
      })
    );
    const scene = generate(recipe, goldenSeed);
    // angle 180 ramps down: the field output is used as-is as an OKLCH L offset,
    // so each row matches tone's shift mapping exactly.
    const expected = [-0.4, 0, 0.4].flatMap((offset) =>
      Array.from({ length: 3 }, () => applyToneHex(base, 'shift', offset, 0))
    );
    expect(fills(scene)).toEqual(expected);
    expect(generate(recipe, goldenSeed)).toEqual(scene);
  });

  it('lets every field type drive colour, deterministically', () => {
    const base = '#3366cc';
    const fields = [
      { type: 'noise', target: 'colour', range: { min: -0.4, max: 0.4 }, scale: 2, octaves: 3 },
      { type: 'radial', target: 'colour', range: { min: -0.4, max: 0.4 } },
      { type: 'linear', target: 'colour', range: { min: -0.4, max: 0.4 }, angle: 90 },
      { type: 'wave', target: 'colour', range: { min: -0.4, max: 0.4 }, angle: 180, phase: 0.25 }
    ];
    const plain = fills(generate(parse(gridRecipe({ fill: { basis: 'defined', color: base } })), goldenSeed));
    for (const field of fields) {
      const recipe = parse(gridRecipe({ fill: { basis: 'defined', color: base }, fields: [field] }));
      const first = generate(recipe, goldenSeed);
      const second = generate(recipe, goldenSeed);
      expect(fills(first)).toEqual(fills(second));
      expect(new Set(fills(first)).size).toBeGreaterThan(1);
      expect(fills(first)).not.toEqual(plain);
    }
  });

  it('takes one salt per field from seed:layerN:field for noise colour sampling', () => {
    const base = '#3366cc';
    const field = { type: 'noise', target: 'colour', range: { min: -0.4, max: 0.4 }, scale: 2, octaves: 2 };
    const recipe = parse(gridRecipe({ fill: { basis: 'defined', color: base }, fields: [field] }));
    const scene = generate(recipe, goldenSeed);
    const salt = createStream(goldenSeed, 0, 'field').float();
    const expected = evaluateFieldV2_5_0(
      parse(gridRecipe({ fill: { basis: 'defined', color: base }, fields: [field] })).layers[0]!.designs
        .fields![0]!,
      0,
      0,
      `${goldenSeed}:0:${salt}`
    );
    expect(fills(scene)).toHaveLength(9);
    expect(fills(scene)[0]).toBe(applyToneHex(base, 'shift', expected, 0));
  });

  it('leaves positions, sizes, rotations, strokes, and line widths alone when colour is field-driven', () => {
    const base = '#3366cc';
    const plain = parse(
      gridRecipe({ fill: { basis: 'defined', color: base }, stroke: { basis: 'defined', color: '#ffffff' } })
    );
    const fielded = parse(
      gridRecipe({
        fill: { basis: 'defined', color: base },
        stroke: { basis: 'defined', color: '#ffffff' },
        fields: [{ type: 'linear', target: 'colour', range: { min: -0.4, max: 0.4 }, angle: 180 }]
      })
    );
    const composition = (scene: Scene) =>
      scene.items.map(({ x, y, size, rotation, stroke, lineWidth }) => ({
        x,
        y,
        size,
        rotation,
        stroke,
        lineWidth
      }));
    expect(composition(generate(fielded, goldenSeed))).toEqual(composition(generate(plain, goldenSeed)));
    expect(fills(generate(fielded, goldenSeed))).not.toEqual(fills(generate(plain, goldenSeed)));
  });

  it('lets a locked fill trait override a colour field', () => {
    const base = '#3366cc';
    const unfielded = parse(gridRecipe({ fill: { basis: 'defined', color: base } }));
    const baseScene = generate(unfielded, 'base-seed');
    const locked = parse({
      ...gridRecipe({
        fill: { basis: 'defined', color: base },
        fields: [{ type: 'linear', target: 'colour', range: { min: -0.5, max: 0.5 }, angle: 180 }]
      }),
      base: { scene: baseScene, lock: ['fill'] }
    });
    const scene = generate(locked, 'new-seed');
    expect(fills(scene)).toEqual(fills(baseScene));
  });

  it('keeps null fills null, exactly as tone does', () => {
    const recipe = parse(
      gridRecipe({
        fill: { basis: 'none' },
        fields: [{ type: 'linear', target: 'colour', range: { min: -0.4, max: 0.4 }, angle: 180 }]
      })
    );
    expect(fills(generate(recipe, goldenSeed)).every((fill) => fill === null)).toBe(true);
  });

  it('applies colour fields under tessellate, which fixes only size and rotation', () => {
    const base = '#3366cc';
    const layout = { style: 'tessellate', columns: 4 };
    const plain = parse(gridRecipe({ layout, fill: { basis: 'defined', color: base } }));
    const fielded = parse(
      gridRecipe({
        layout,
        fill: { basis: 'defined', color: base },
        fields: [{ type: 'linear', target: 'colour', range: { min: -0.4, max: 0.4 }, angle: 180 }]
      })
    );
    expect(fills(generate(fielded, goldenSeed))).not.toEqual(fills(generate(plain, goldenSeed)));
    expect(generate(fielded, goldenSeed)).toEqual(generate(fielded, goldenSeed));
  });

  it('applies size, rotation, and colour fields together on independent targets', () => {
    const base = '#3366cc';
    const recipe = parse(
      gridRecipe({
        fill: { basis: 'defined', color: base },
        size: { min: 10, max: 30 },
        fields: [
          { type: 'linear', target: 'size', range: { min: 10, max: 30 }, angle: 180 },
          { type: 'linear', target: 'rotation', range: { min: 0, max: 180 }, angle: 180 },
          { type: 'linear', target: 'colour', range: { min: -0.4, max: 0.4 }, angle: 180 }
        ]
      })
    );
    const scene = generate(recipe, goldenSeed);
    expect(sizes(scene).map(round)).toEqual([10, 10, 10, 20, 20, 20, 30, 30, 30]);
    expect(rotations(scene).map(round)).toEqual([0, 0, 0, 90, 90, 90, 180, 180, 180]);
    expect(fills(scene)).toEqual(
      [-0.4, 0, 0.4].flatMap((offset) =>
        Array.from({ length: 3 }, () => applyToneHex(base, 'shift', offset, 0))
      )
    );
  });

  it('treats a density field value as a keep probability and culls deterministically', () => {
    const plain = parse(gridRecipe());
    const density = parse(
      gridRecipe({
        fields: [{ type: 'linear', target: 'density', range: { min: 0, max: 1 }, angle: 180 }]
      })
    );
    const full = generate(plain, goldenSeed);
    const scene = generate(density, goldenSeed);
    const field = density.layers[0]!.designs.fields![0]!;
    const stream = createStream(goldenSeed, 0, 'field');
    const salt = stream.float();
    // angle 180 ramps down the canvas, so the keep probability is each row's y:
    // top 0 (cull), middle 0.5, bottom 1 (keep). Each slot gets one draw after the salt.
    const expected = full.items.filter((item) => {
      const draw = stream.float();
      const value = evaluateFieldV2_5_0(field, item.x / 100, item.y / 100, `${goldenSeed}:0:${salt}`);
      return draw >= 1 - clamp01(value);
    });
    expect(scene.items).toEqual(expected);
    expect(scene.items.length).toBeGreaterThan(0);
    expect(scene.items.length).toBeLessThan(full.items.length);
    expect(generate(density, goldenSeed)).toEqual(scene);
  });

  it('keeps every triangle at keep 1 and none at keep 0, clamping out-of-range values', () => {
    const plain = generate(parse(gridRecipe()), goldenSeed);
    const cases = [
      { range: { min: 1, max: 1 }, keepAll: true },
      { range: { min: 2, max: 3 }, keepAll: true },
      { range: { min: 0, max: 0 }, keepAll: false },
      { range: { min: -3, max: -1 }, keepAll: false }
    ];
    for (const { range, keepAll } of cases) {
      const recipe = parse(gridRecipe({ fields: [{ type: 'wave', target: 'density', range, angle: 0 }] }));
      expect(generate(recipe, goldenSeed).items).toEqual(keepAll ? plain.items : []);
    }
  });

  it('lets every field type drive density deterministically', () => {
    const layout = { style: 'grid', rows: 5, columns: 5 };
    const plain = generate(parse(gridRecipe({ layout })), goldenSeed);
    const fields = [
      { type: 'noise', target: 'density', range: { min: 0.3, max: 0.7 }, scale: 2, octaves: 3 },
      { type: 'radial', target: 'density', range: { min: 0.3, max: 0.7 } },
      { type: 'linear', target: 'density', range: { min: 0.3, max: 0.7 }, angle: 90 },
      { type: 'wave', target: 'density', range: { min: 0.3, max: 0.7 }, angle: 0 }
    ];
    const fullIds = new Set(plain.items.map((item) => item.id));
    for (const field of fields) {
      const recipe = parse(gridRecipe({ layout, fields: [field] }));
      const first = generate(recipe, goldenSeed);
      const second = generate(recipe, goldenSeed);
      expect(first.items).toEqual(second.items);
      expect(first.items.length).toBeGreaterThan(0);
      expect(first.items.length).toBeLessThan(plain.items.length);
      expect(first.items.every((item) => fullIds.has(item.id))).toBe(true);
    }
  });

  it('culls after placement retry and leaves survivors at their placed positions', () => {
    const layout = { style: 'random', count: 24 };
    const image = { source: { type: 'data-uri', uri: quadrant2x2Uri }, fit: 'fill' };
    const shared = {
      layout,
      image,
      fill: { basis: 'pixel' },
      size: { min: 10, max: 20, format: 'percent', basis: 'canvas-width' },
      rotate: { basis: 'random', min: 0, max: 360 },
      placement: {
        when: { match: { type: 'color', color: '#ffffff', tolerance: 0 } },
        action: 'retry',
        maxAttempts: 8,
        sample: 'vertices'
      }
    };
    const placedOnly = parse(gridRecipe(shared));
    const density = parse(
      gridRecipe({
        ...shared,
        fields: [{ type: 'radial', target: 'density', range: { min: 0.3, max: 0.7 } }]
      })
    );
    const placed = generate(placedOnly, goldenSeed);
    const scene = generate(density, goldenSeed);
    const field = density.layers[0]!.designs.fields![0]!;
    const salt = createStream(goldenSeed, 0, 'field').float();
    const draws = densityDraws(goldenSeed, 0, 1, layout.count);
    // Placement and all other draws happened for every slot, including culled ones,
    // so survivors are exactly the placement survivors whose own slot draw passes.
    const expected = placed.items.filter((item) => {
      const value = evaluateFieldV2_5_0(field, item.x / 100, item.y / 100, `${goldenSeed}:0:${salt}`);
      return draws[itemIndex(item)]! >= 1 - clamp01(value);
    });
    expect(scene.items).toEqual(expected);
    expect(scene.items.length).toBeGreaterThan(0);
    expect(scene.items.length).toBeLessThan(placed.items.length);
  });

  it('never culls a pinned item with a locked position', () => {
    const baseScene = generate(parse(gridRecipe()), 'base-seed');
    const locked = parse({
      ...gridRecipe({ fields: [{ type: 'radial', target: 'density', range: { min: 0, max: 0 } }] }),
      base: { scene: baseScene, lock: ['position'] }
    });
    const scene = generate(locked, 'new-seed');
    expect(scene.items).toHaveLength(baseScene.items.length);
    expect(scene.items.map(({ x, y }) => ({ x, y }))).toEqual(baseScene.items.map(({ x, y }) => ({ x, y })));
  });

  it('applies density under tessellate', () => {
    const layout = { style: 'tessellate', columns: 4 };
    const plain = generate(parse(gridRecipe({ layout })), goldenSeed);
    const keepAll = parse(
      gridRecipe({ layout, fields: [{ type: 'radial', target: 'density', range: { min: 1, max: 1 } }] })
    );
    expect(generate(keepAll, goldenSeed).items).toEqual(plain.items);
    const none = parse(
      gridRecipe({ layout, fields: [{ type: 'radial', target: 'density', range: { min: 0, max: 0 } }] })
    );
    expect(generate(none, goldenSeed).items).toEqual([]);
    const mixed = parse(
      gridRecipe({ layout, fields: [{ type: 'radial', target: 'density', range: { min: 0.3, max: 0.7 } }] })
    );
    const scene = generate(mixed, goldenSeed);
    expect(scene.items.length).toBeGreaterThan(0);
    expect(scene.items.length).toBeLessThan(plain.items.length);
    expect(generate(mixed, goldenSeed)).toEqual(scene);
  });

  it('charges density-culled slots to the unchanged declared item budget', () => {
    const designs = {
      layout: { style: 'random', count: 200_000 },
      size: { min: 10, max: 30, format: 'percent', basis: 'canvas-width' },
      palette: ['#ffffff'],
      fill: { basis: 'defined', color: '#ffffff' },
      stroke: { basis: 'none' },
      rotate: { basis: 'defined', value: 0 },
      fields: [{ type: 'wave', target: 'density', range: { min: 0, max: 0 }, angle: 0 }]
    };
    const recipe = parse({
      schemaVersion: 1,
      canvas: { width: 100, height: 100, background: '#101014' },
      layers: [{ designs }, { designs: { ...designs, layout: { style: 'random', count: 1 } } }]
    });
    expect(() => generate(recipe, goldenSeed)).toThrow(/item count across layers exceeds 200000/);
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
      if (usesSierpinski(recipe)) continue;
      if (recipe.layers.some((layer) => layer.designs.fields !== undefined)) continue;
      if (
        recipe.layers.some(
          (layer) => 'jitter' in layer.designs.layout && layer.designs.layout.jitter !== undefined
        )
      ) {
        continue;
      }
      if (
        recipe.layers.some(
          (layer) =>
            layer.designs.layout.style === 'tessellate' &&
            'angle' in layer.designs.layout &&
            layer.designs.layout.angle !== undefined
        )
      ) {
        continue;
      }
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
