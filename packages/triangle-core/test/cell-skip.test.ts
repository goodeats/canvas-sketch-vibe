import { expect, it } from 'vitest';
import { generate, parseRecipe } from '../src/index.js';

const grid = { style: 'grid', rows: 10, columns: 10 };
function recipe(layout: object, stacked = false) {
  const designs = {
    layout,
    size: { min: 5, max: 12 },
    palette: ['#ff0000', '#00ff00'],
    fill: { basis: 'palette-random' }
  };
  return parseRecipe({
    schemaVersion: 1,
    canvas: { width: 200, height: 200, background: '#ffffff' },
    layers: [{ designs }, { designs: stacked ? { ...designs, layout: grid, layouts: [layout] } : designs }]
  });
}

it('shares gaps across rolls and stacked layers without shifting surviving items', () => {
  const input = recipe({ ...grid, skipRatio: 0.27, skipSeed: 'glyph' }, true);
  const items = generate(input, 'a').items.filter((item) => item.layer === 0);
  const positions = items.map(({ x, y }) => [x, y]);
  expect(items.length).toBeGreaterThan(50);
  expect(items.length).toBeLessThan(95);
  expect(
    generate(input, 'b')
      .items.filter((item) => item.layer === 1)
      .map(({ x, y }) => [x, y])
  ).toEqual(positions);
  const ids = new Set(items.map((item) => item.id));
  expect(generate(recipe(grid), 'a').items.filter((item) => ids.has(item.id))).toEqual(items);
  expect(() => generate(input, 'a', '2.15.0')).toThrow(/does not support skipRatio/);
});

it.each([grid, { style: 'tessellate', columns: 5 }, { style: 'sierpinski', depth: 3 }])(
  'respects both endpoints for $style',
  (layout) => {
    const full = generate(recipe(layout), 'seed').items;
    expect(full.length).toBeGreaterThan(0);
    expect(generate(recipe({ ...layout, skipRatio: 0 }), 'seed').items).toEqual(full);
    expect(generate(recipe({ ...layout, skipRatio: 1 }), 'seed').items).toEqual([]);
  }
);

it.each([-0.01, 1.01])('rejects invalid skipRatio %s', (skipRatio) => {
  expect(() => recipe({ ...grid, skipRatio })).toThrow();
});

it('varies gaps with the explicit seed or, by default, the roll and layer', () => {
  function cells(roll: string, layer: number, skipSeed?: string) {
    return generate(recipe({ ...grid, skipRatio: 0.5, skipSeed }), roll)
      .items.filter((item) => item.layer === layer)
      .map(({ x, y }) => [x, y]);
  }
  expect(cells('a', 0, 'one')).not.toEqual(cells('a', 0, 'two'));
  expect(cells('a', 0)).not.toEqual(cells('b', 0));
  expect(cells('a', 0)).not.toEqual(cells('a', 1));
});
