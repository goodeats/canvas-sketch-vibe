import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { generate, parseRecipe, RecipeError, renderSvg } from '../src/index.js';
import { openStore } from '../src/store/index.js';

function fixture(name: string) {
  return JSON.parse(readFileSync(new URL(`../fixtures/recipes/v1/${name}.json`, import.meta.url), 'utf8'));
}
const grid = fixture('grid-minimal');
const defaults = grid.layers[0].designs;
const ref = (layer: number | string) => ({ $ref: { layer } });
const shared = { ...grid, designs: { ...defaults, palettes: [{ colors: ['#112233'] }] } };
it('resolves visible stacks through named and indexed references and replaces inherited stacks locally', () => {
  const recipe = parseRecipe({
    ...shared,
    layers: [
      { name: 'base' },
      { designs: { palette: ref('base') } },
      { designs: { palette: ref(1) } },
      { designs: { palette: ['#ffffff'] } },
      { designs: { palettes: [{ colors: ['#123456'] }] } }
    ]
  });
  const scene = generate(recipe, 'a');
  expect(scene.items.filter((_, i) => i % 30 === 0).map((item) => item.fill)).toEqual([
    '#112233',
    '#112233',
    '#112233',
    '#ffffff',
    '#123456'
  ]);
  expect(() => generate(recipe, 'a', '2.18.0')).toThrow(RecipeError);
});
it('rejects reference-only inputs on historical pins', () => {
  const recipe = parseRecipe({
    ...grid,
    layers: [...grid.layers, { designs: { ...defaults, size: ref(0) } }]
  });
  expect(() => generate(recipe, 'a', '2.18.0')).toThrow(/shared designs/);
});
it.each([
  [0, 0],
  [1, 0],
  [2, 0],
  ['missing', 0]
])('rejects invalid links %s to %s', (a, b) => {
  expect(() =>
    parseRecipe({ ...shared, layers: [a, b].map((layer) => ({ designs: { size: ref(layer) } })) })
  ).toThrow(RecipeError);
});
it('keeps shared PNG and references compact through SQLite and JSON round trips', () => {
  const designs = fixture('poster-mosaic-grid').layers[0].designs;
  const input = { ...grid, name: 'shared', designs, layers: [{}, { designs: { image: ref(0) } }] };
  const store = openStore(':memory:');
  try {
    const recipe = parseRecipe(input);
    expect(() => store.saveRecipe(recipe, { engineVersion: '2.18.0' })).toThrow(RecipeError);
    store.saveRecipe(recipe);
    const saved = store.getRevision('shared');
    expect(saved.json).toEqual(input);
    expect(JSON.parse(JSON.stringify(saved.recipe))).toEqual(input);
    expect(generate(saved.recipe, 'a').items).toEqual(
      generate(parseRecipe({ ...grid, layers: [{ designs }, { designs }] }), 'a', '2.18.0').items
    );
  } finally {
    store.close();
  }
});
it.each([false, true])('retains 2.18 output with skip %s', (skip) => {
  const recipe = parseRecipe({
    ...grid,
    layers: [{ designs: { ...defaults, fill: skip ? { ...defaults.fill, skip } : defaults.fill } }]
  });
  const old = generate(recipe, 'b', '2.18.0');
  const next = generate(recipe, 'b', '2.19.0');
  expect(next).toEqual({ ...old, engineVersion: next.engineVersion });
  expect(renderSvg(next)).toEqual(renderSvg(old));
});
it('uses visible default stacks and requires a fallback for hidden stacks', () => {
  const input = {
    ...grid,
    layers: [{}],
    designs: { ...defaults, palette: undefined, palettes: [{ colors: ['#abcdef'] }] }
  };
  expect(generate(parseRecipe(input), 'a').items[0]?.fill).toBe('#abcdef');
  expect(() =>
    parseRecipe({
      ...input,
      designs: { ...input.designs, palettes: [{ colors: ['#abcdef'], hidden: true }] }
    })
  ).toThrow(RecipeError);
});
it('replaces a shared fill with a local paint list and vice versa', () => {
  const fills = [{ basis: 'defined', color: '#123456' }];
  const local = parseRecipe({ ...grid, designs: defaults, layers: [{ designs: { fills } }] });
  const inherited = parseRecipe({
    ...grid,
    designs: { ...defaults, fill: { basis: 'none' }, fills },
    layers: [{}, { designs: { fill: defaults.fill } }]
  });
  expect(generate(local, 'a').items[0]?.paints).toEqual(generate(inherited, 'a').items[0]?.paints);
  expect(generate(inherited, 'a').items[30]?.fill).toEqual(defaults.palette[0]);
});

it('preserves 2.18 scenes and SVG across existing v1 fixtures', () => {
  for (const file of readdirSync(new URL('../fixtures/recipes/v1/', import.meta.url))) {
    if (!file.endsWith('.json')) continue;
    const recipe = parseRecipe(fixture(file.slice(0, -5)));
    const previous = generate(recipe, 'golden', '2.18.0');
    const current = generate(recipe, 'golden', '2.19.0');
    expect(current, file).toEqual({ ...previous, engineVersion: current.engineVersion });
    expect(renderSvg(current), file).toBe(renderSvg(previous));
  }
});
