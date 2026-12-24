import { expect, it } from 'vitest';
import { COMPOSER_ENGINE_VERSION, type Composer, compileComposerToRecipe } from '../src/composer.js';
import { generate } from '../src/generate.js';
import { parseRecipe } from '../src/recipe/parse-recipe.js';

const base = {
  canvas: { width: 400, height: 300, background: '#112233' },
  palette: ['#ff8844', '#eeeeee']
};

it.each<[Composer['layers'][number]['layout'], number]>([
  [{ style: 'random', count: 12 }, 12],
  [{ style: 'grid', rows: 3, columns: 4 }, 12],
  [{ style: 'tessellate', columns: 6 }, 21],
  [{ style: 'sierpinski', depth: 3 }, 27]
])('compiles and repeats %j', (layout, count) => {
  const input = { ...base, layers: [{ layout }] };
  const recipe = compileComposerToRecipe(input);
  expect(recipe.layers[0]?.designs.layout).toEqual(layout);
  const again = compileComposerToRecipe(JSON.parse(JSON.stringify(input)));
  expect(JSON.stringify(again)).toBe(JSON.stringify(recipe));
  const scene = generate(parseRecipe(JSON.parse(JSON.stringify(recipe))), 'proof', COMPOSER_ENGINE_VERSION);
  expect(scene.items).toHaveLength(count);
  expect(generate(again, 'proof', COMPOSER_ENGINE_VERSION)).toEqual(scene);
});

it('preserves layer order and expands outline paint over solid', () => {
  const layout = { style: 'random', count: 3 };
  const recipe = compileComposerToRecipe({
    ...base,
    layers: [{ layout }, { layout, paint: 'outline', opacity: 0.4 }]
  });
  expect(recipe.layers).toMatchObject([
    { designs: { palette: base.palette, fill: { basis: 'palette-random' } } },
    { opacity: 0.4, designs: { fill: { basis: 'none' }, stroke: { basis: 'palette-random' } } }
  ]);
});

const layer = { layout: { style: 'random', count: 1 } };
it.each([
  { extra: true },
  { palette: [] },
  { palette: ['red'] },
  { canvas: { ...base.canvas, width: 0 } },
  { layers: [] },
  { layers: [{ ...layer, typo: true }] },
  { layers: [{ ...layer, paint: 'unknown' }] },
  { layers: [{ layout: { style: 'grid', rows: 2, columns: 3, count: 4 } }] },
  { layers: [{ layout: { style: 'scatter' } }] },
  { layers: [{ layout: { style: 'grid', rows: 500, columns: 500 } }] }
])('rejects invalid composer %j', (patch) => {
  expect(() => compileComposerToRecipe({ ...base, layers: [layer], ...patch })).toThrow();
});
