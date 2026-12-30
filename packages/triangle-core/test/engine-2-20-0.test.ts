import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { generate, parseRecipe, renderSvg, validateRecipe } from '../src/index.js';

function fixture(path: string) {
  return JSON.parse(readFileSync(new URL('../fixtures/' + path, import.meta.url), 'utf8'));
}
const input = fixture('engines/2.20.0/flow.json');
const golden = fixture('engines/2.20.0/flow-golden.json');
function flow(layout: Record<string, unknown>, overrides: Record<string, unknown> = {}) {
  return {
    ...input,
    layers: [{ designs: { ...input.layers[0].designs, layout: { style: 'flow', ...layout }, ...overrides } }]
  };
}
it.each(['noise', 'wave', 'linear', 'radial'])(
  'replays %s particles and final tangents after serialization',
  (type) => {
    const recipe = parseRecipe(flow({ field: { type }, alignToTangent: true }));
    const scene = generate(recipe, 'golden');
    expect(scene.items).toHaveLength(500);
    expect(scene.items.slice(0, 2).map(({ x, y, rotation }) => [x, y, rotation])).toEqual(golden[type]);
    expect(generate(parseRecipe(JSON.parse(JSON.stringify(recipe))), 'golden')).toEqual(scene);
  }
);
it('advects east across the frame edge without overriding explicit zero or default rotation', () => {
  const layout = { field: { type: 'linear' }, count: 1, steps: 8, stepSize: 0.1 };
  const item = (raw: unknown) => generate(parseRecipe(raw), 'golden').items[0]!;
  const start = item(flow({ ...layout, strength: 0 }));
  const end = item(flow({ ...layout, alignToTangent: true }));
  expect(end.x).toBeCloseTo((start.x + 320) % 400);
  expect(end.y).toBe(start.y);
  expect(end.rotation).toBe(90);
  expect(item(flow(layout)).rotation).toBe(0);
  expect(
    item(flow({ ...layout, alignToTangent: true }, { rotate: { basis: 'defined', value: 0 } })).rotation
  ).toBe(0);
});
it('keeps locked rotations on a stacked flow layout while advecting the same particles', () => {
  const raw = flow(
    { count: 1 },
    { layouts: [{ style: 'flow', field: { type: 'wave' }, count: 20, alignToTangent: true }] }
  );
  const scene = generate(parseRecipe(raw), 'golden');
  expect(scene.items).toHaveLength(20);
  expect(scene.items.some((item) => item.rotation === 270)).toBe(true);
  const base = generate(
    parseRecipe(flow({ count: 20 }, { rotate: { basis: 'defined', value: 17 } })),
    'base'
  );
  const locked = generate(parseRecipe({ ...raw, base: { scene: base, lock: ['rotation'] } }), 'golden');
  expect(locked.items).toEqual(scene.items.map((item) => ({ ...item, rotation: 17 })));
});
it('rejects invalid counts, combined overflow and older pins', () => {
  for (const count of [0, 1.5, 200001]) expect(() => validateRecipe(flow({ count }))).toThrow();
  const raw = flow({ count: 100001 });
  expect(() => validateRecipe({ ...raw, layers: [...raw.layers, ...raw.layers] })).toThrow(/200000/);
  expect(() => generate(parseRecipe(input), 'a', '2.19.0')).toThrow(/does not support flow/);
});
it('preserves 2.19 scenes and SVG across existing v1 fixtures', () => {
  for (const file of readdirSync(new URL('../fixtures/recipes/v1/', import.meta.url))) {
    if (!file.endsWith('.json')) continue;
    const recipe = parseRecipe(fixture('recipes/v1/' + file));
    const previous = generate(recipe, 'golden', '2.19.0');
    const current = generate(recipe, 'golden', '2.20.0');
    expect(current, file).toEqual({ ...previous, engineVersion: current.engineVersion });
    expect(renderSvg(current), file).toBe(renderSvg(previous));
  }
});
