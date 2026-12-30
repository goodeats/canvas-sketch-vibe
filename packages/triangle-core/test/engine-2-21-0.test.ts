import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { generate, parseRecipe, renderSvg } from '../src/index.js';

function fixture(name: string) {
  return readFileSync(new URL(`../fixtures/engines/2.21.0/${name}`, import.meta.url), 'utf8');
}
it.each([
  ['nested-triangle', { count: 1, inset: 0.7 }],
  ['nested-triangle', { count: 3, inset: 1 }],
  ['chevron', { thickness: 0 }],
  ['regular-polygon', { sides: 3.5 }]
] as const)('renders %s and rejects invalid parameters %j', (name, invalid) => {
  const input = JSON.parse(fixture(`${name}.json`));
  const recipe = parseRecipe(input);
  expect(renderSvg(generate(recipe, 'golden', '2.21.0'))).toBe(fixture(`${name}.svg`));
  expect(() => generate(recipe, 'golden', '2.20.0')).toThrow(/does not support parametric shapes/);
  input.layers[0].designs.template.params = invalid;
  expect(() => parseRecipe(input)).toThrow();
});

it.each([
  { style: 'tessellate', columns: 4 },
  { style: 'sierpinski', depth: 2 }
])('draws both paints on every $style polygon', (layout) => {
  const input = JSON.parse(fixture('regular-polygon.json'));
  const designs = input.layers[0].designs;
  designs.layout = layout;
  designs.fills = [{ ...designs.fill, opacity: 0.5 }];
  designs.fill = { basis: 'none' };
  const scene = generate(parseRecipe(input), 'stack', '2.21.0');
  const svg = renderSvg(scene);
  expect(scene.items.length).toBeGreaterThan(0);
  expect(svg.match(/<path d="[^"]+" fill="#\w+" fill-opacity="0.5"/g)).toHaveLength(scene.items.length);
  expect(svg.match(/<path d="[^"]+" fill="none" stroke="#ffffff"/g)).toHaveLength(scene.items.length);
});
