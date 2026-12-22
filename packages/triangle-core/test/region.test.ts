import { readFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { expect, it } from 'vitest';
import { generate, renderSvg, validateRecipe } from '../src/index.js';

function recipe(region: object) {
  return validateRecipe({
    schemaVersion: 1,
    canvas: { width: 200, height: 100, background: '#ffffff' },
    layers: [
      {
        region,
        designs: {
          layout: { style: 'tessellate', columns: 6 },
          size: { min: 1, max: 1 },
          palette: ['#000000'],
          fill: { basis: 'palette-random' }
        }
      }
    ]
  }).recipe;
}

it.each([
  [{ shape: 'inset', margin: 20 }, 45, 25, 35, 25],
  [{ shape: 'circle', x: 50, y: 50, radius: 30 }, 125, 50, 135, 50],
  [{ shape: 'ellipse', x: 50, y: 50, rx: 35, ry: 20 }, 160, 50, 100, 75],
  [
    {
      shape: 'polygon',
      points: [
        [0, 0],
        [100, 0],
        [0, 100]
      ]
    },
    50,
    50,
    150,
    50
  ],
  [{ shape: 'band', axis: 'x', start: 20, end: 40 }, 60, 90, 90, 90],
  [{ shape: 'band', axis: 'y', start: 20, end: 40 }, 170, 30, 170, 50]
] as const)('clips and inverts %j', (region, x, y, u, v) => {
  for (const invert of [false, true]) {
    const input = recipe({ ...region, invert });
    const svg = renderSvg(generate(input, 'mask'));
    expect(renderSvg(generate(input, 'mask'))).toEqual(svg);
    const { pixels, width } = new Resvg(svg).render();
    const dark = (a: number, b: number) => pixels[4 * (b * width + a)]! < 128;
    expect([dark(x, y), dark(u, v)]).toEqual([!invert, invert]);
  }
});

it('rejects invalid regions and unsupported pins', () => {
  expect(() =>
    recipe({
      shape: 'polygon',
      points: [
        [0, 0],
        [1, 1]
      ]
    })
  ).toThrow();
  expect(() => recipe({ shape: 'band', axis: 'x', start: 60, end: 30 })).toThrow();
  expect(() => generate(recipe({ shape: 'inset', margin: 10 }), 'mask', '2.16.0')).toThrow(
    /does not support/
  );
});

it('intersects an inverted circle with the tessellation frame', async () => {
  const input = JSON.parse(
    readFileSync(new URL('../fixtures/regions/layer-region.json', import.meta.url), 'utf8')
  );
  const svg = renderSvg(generate(validateRecipe(input).recipe, 'golden'));
  await expect(svg).toMatchFileSnapshot('__goldens__/v1/layer-region.svg');
});
