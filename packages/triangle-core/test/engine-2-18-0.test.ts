import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { generate, parseRecipe, RecipeError, renderSvg } from '../src/index.js';

const red = '#ff0000';
const blue = '#0000ff';
const loop = { basis: 'palette-loop' };
const reverse = { basis: 'palette-loop-reverse', skip: true };
const random = { basis: 'palette-random' };
function recipe(overrides: Record<string, unknown>) {
  const input = JSON.parse(
    readFileSync(new URL('../fixtures/recipes/v1/green-field.json', import.meta.url), 'utf8')
  );
  Object.assign(input.layers[0].designs, {
    layout: { style: 'grid', rows: 8, columns: 8 },
    palette: [red, blue],
    fill: overrides.fills ? { basis: 'none' } : loop,
    stroke: overrides.strokes ? { basis: 'none' } : loop,
    ...overrides
  });
  return parseRecipe(input);
}
function roll(overrides: Record<string, unknown>) {
  return generate(recipe(overrides), 'skip', '2.18.0');
}

it.each(['fill', 'stroke'] as const)('cycles only the opted-in %s', (key) => {
  const other = key === 'fill' ? 'stroke' : 'fill';
  const items = roll({ [key]: { ...loop, skip: true }, [other]: { ...loop, skip: false } }).items.slice(0, 4);
  expect(items.map((item) => item[key])).toEqual([red, blue, null, red]);
  expect(items.map((item) => item[other])).toEqual([red, blue, red, blue]);
  if (key === 'stroke') expect(items[2]?.lineWidth).toBe(0);
});

it('reverses the entire cycle and retains sibling paints', () => {
  const items = roll({ fills: [loop, reverse], strokes: [{ ...loop, skip: true }, reverse] }).items;
  expect(items.slice(0, 3).map((item) => item.paints?.map((p) => p.fill ?? p.stroke))).toEqual([
    [red, red],
    [blue, blue, blue, blue],
    [red, red, red]
  ]);
});

it.each(['fill', 'stroke'] as const)('weights random %s skips without shifting the other stream', (key) => {
  const other = key === 'fill' ? 'stroke' : 'fill';
  const draws = (skipWeight?: number) =>
    roll({
      palette: [{ color: red, weight: 2 }, blue],
      [key]: { ...random, skip: true, skipWeight },
      [other]: random
    }).items;
  const items = draws();
  expect(items).toEqual(draws(1));
  const skipped = items.filter((item) => item[key] === null).length;
  expect(skipped).toBeGreaterThan(0);
  const heavy = draws(10);
  expect(heavy.filter((item) => item[key] === null).length).toBeGreaterThan(skipped);
  expect(items.map((item) => item[other])).toEqual(heavy.map((item) => item[other]));
});

it.each([
  { fill: reverse },
  { stroke: reverse },
  { fills: [loop, reverse] },
  { strokes: [{ ...random, skipWeight: 2 }] }
])('rejects %j on older pins', (options) => {
  const input = recipe(options);
  expect(() => generate(input, 'skip', '2.17.0')).toThrow(RecipeError);
  expect(() => generate(input, 'skip', '2.13.0')).toThrow(/2.18.0/);
});

it('keeps empty slots out of palettes and requires positive weights', () => {
  expect(() => recipe({ palette: [red, 'none'] })).toThrow(RecipeError);
  expect(() => recipe({ stroke: { ...random, skip: true, skipWeight: 0 } })).toThrow(RecipeError);
});

it('preserves scene data and SVG for existing paints', () => {
  const input = recipe({ fills: [loop, random], strokes: [random, { basis: 'palette-loop-reverse' }] });
  const previous = generate(input, 'skip', '2.17.0');
  const current = generate(input, 'skip', '2.18.0');
  expect(current).toEqual({ ...previous, engineVersion: '2.18.0' });
  expect(renderSvg(current)).toBe(renderSvg(previous));
});
