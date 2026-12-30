import { createHash } from 'node:crypto';
import { PNG } from 'pngjs';
import { expect, it } from 'vitest';
import { generate, parseRecipe, renderSvg } from '../src/index.js';
import { renderPng } from '../src/render/render-png.js';

const recipe = {
  schemaVersion: 1,
  canvas: { width: 128, height: 96, background: '#808080' },
  layers: [
    {
      designs: {
        layout: { style: 'random', count: 14 },
        size: { min: 12, max: 45, format: 'percent', basis: 'canvas-width' },
        palette: ['#132445', '#ffd684', '#ed553b'],
        fill: { basis: 'palette-random' }
      }
    }
  ]
};
const passes = [{ type: 'grain', amount: 0.6 }, { type: 'ribbed' }, { type: 'dither' }];
function draw(surface?: unknown[]) {
  return renderSvg(generate(parseRecipe({ ...recipe, surface }), 'golden', '2.22.0'));
}

it('keeps untextured SVG identical and rejects surface on older engines', () => {
  expect(draw()).toBe(renderSvg(generate(parseRecipe(recipe), 'golden', '2.21.0')));
  expect(() => generate(parseRecipe({ ...recipe, surface: passes }), 'golden', '2.21.0')).toThrow(
    /does not support surface/
  );
});

it('renders ordered grain, glass and Bayer SVG and PNG goldens', () => {
  const svg = draw(passes);
  const png = renderPng(svg);
  expect(createHash('sha256').update(svg).digest('hex')).toBe(
    '9cebd4415ea7b7cd81b4385bf5618f752fb88aa8974f29f9876db89a39acff4c'
  );
  expect(createHash('sha256').update(png).digest('hex')).toBe(
    '58bf0a3a111d7f8be93b653602cfc75a84f4e273b5a127f2ad126752bd8052a8'
  );
  expect(draw([...passes].reverse())).not.toBe(svg);
  const { data } = PNG.sync.read(png);
  const colors = new Set<string>();
  for (let i = 0; i < data.length; i += 4) colors.add(`#${data.toString('hex', i, i + 3)}`);
  expect(colors).toEqual(new Set(recipe.layers[0]?.designs.palette));
});

it('keeps default grain stable across frame seeds and accepts an explicit seed', () => {
  const frame = (seed: string, grainSeed?: number) =>
    renderSvg(
      generate(
        parseRecipe({
          ...recipe,
          layers: [
            { designs: { ...recipe.layers[0]?.designs, fill: { basis: 'defined', color: '#808080' } } }
          ],
          surface: [{ type: 'grain', seed: grainSeed }]
        }),
        seed,
        '2.22.0'
      )
    );
  expect(frame('a')).toBe(frame('b'));
  expect(frame('a', 42)).not.toBe(frame('a'));
});
