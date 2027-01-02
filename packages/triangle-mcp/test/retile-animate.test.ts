import { ENGINE_VERSION, generate, parseRecipe } from '@canvas-sketch-vibe/triangle-core';
import { describe, expect, it } from 'vitest';
import { applyRetileAnimate, createRetileAnimateMapper } from '../src/retile-animate.js';

const imageUri =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function recipe() {
  return parseRecipe({
    schemaVersion: 1,
    name: 'retile-animate',
    canvas: { width: 64, height: 64, background: '#111111' },
    layers: [
      {
        opacity: 1,
        designs: {
          layout: { style: 'tessellate', columns: 2 },
          size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
          palette: ['#ffffff', '#3366ff'],
          fill: { basis: 'pixel' },
          image: { source: { type: 'data-uri', uri: imageUri } }
        }
      }
    ]
  });
}

describe('retile animate', () => {
  it('ramps a numeric path from the first frame to the last', () => {
    const animated = applyRetileAnimate(
      recipe(),
      [{ path: 'layers.0.opacity', from: 1, to: 0.2, easing: 'linear' }],
      2,
      3,
      'seed'
    );
    expect(animated.layers[0]?.opacity).toBe(0.2);
  });

  it('loops listed values every N frames and ping-pongs without repeating the turn', () => {
    const looped = applyRetileAnimate(
      recipe(),
      [
        {
          path: 'layers.0.designs.fill',
          values: [{ basis: 'pixel' }, { basis: 'palette-random' }],
          mode: 'loop',
          every: 2
        }
      ],
      2,
      4,
      'seed'
    );
    expect(looped.layers[0]?.designs.fill).toEqual({ basis: 'palette-random' });

    const ping = applyRetileAnimate(
      recipe(),
      [{ path: 'layers.0.opacity', values: [1, 0.5, 0.2], mode: 'pingpong', every: 1 }],
      3,
      5,
      'seed'
    );
    expect(ping.layers[0]?.opacity).toBe(0.5);
  });

  it('picks random values from the tool seed so the same seed repeats', () => {
    const entry = {
      path: 'layers.0.opacity',
      values: [1, 0.4, 0.1],
      mode: 'random' as const,
      every: 1
    };
    const opacities = (seed: string) =>
      [0, 1, 2, 3, 4, 5, 6, 7].map(
        (frame) => applyRetileAnimate(recipe(), [entry], frame, 8, seed).layers[0]?.opacity
      );
    const first = opacities('lock-seed');
    expect(opacities('lock-seed')).toEqual(first);
    expect(new Set(first).size).toBeGreaterThan(1);
    expect(first.every((value) => value === 1 || value === 0.4 || value === 0.1)).toBe(true);
  });

  it('rejects unknown paths and invalid values with the path in the error', () => {
    expect(() =>
      createRetileAnimateMapper(recipe(), [{ path: 'layers.0.notAField', from: 0, to: 1 }], 'seed')
    ).toThrow(/layers\.0\.notAField/);
    expect(() =>
      createRetileAnimateMapper(recipe(), [{ path: 'layers.0.opacity', from: 0, to: 4 }], 'seed')
    ).toThrow(/layers\.0\.opacity/);
  });

  it('changes generated output when fill basis steps from pixel to palette', () => {
    const mapper = createRetileAnimateMapper(
      recipe(),
      [
        {
          path: 'layers.0.designs.fill',
          values: [{ basis: 'pixel' }, { basis: 'palette-loop' }],
          mode: 'loop',
          every: 1
        }
      ],
      'seed'
    );
    const frame0 = generate(mapper!(recipe(), 0, 2), 'seed', ENGINE_VERSION);
    const frame1 = generate(mapper!(recipe(), 1, 2), 'seed', ENGINE_VERSION);
    expect(frame0.items.map((item) => item.fill)).not.toEqual(frame1.items.map((item) => item.fill));
  });

  it('merges nested layout.columns into the existing tessellate object like animating the whole layout', () => {
    const imageUri =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const stacked = parseRecipe({
      schemaVersion: 1,
      name: 'columns-merge',
      canvas: { width: 128, height: 128, background: '#111111' },
      layers: [9, 27, 81].map((columns, index) => ({
        designs: {
          layout: { style: 'tessellate' as const, columns, angle: 45, jitter: 0.1 },
          size: { min: 10, max: 10, format: 'percent' as const, basis: 'canvas-width' as const },
          palette: ['#ffffff', '#ff6600'],
          fill: index === 0 ? { basis: 'palette-random' as const } : { basis: 'none' as const },
          stroke: index === 0 ? { basis: 'none' as const } : { basis: 'palette-random' as const },
          line: { width: 1, format: 'pixel' as const, basis: 'size' as const },
          image: { source: { type: 'data-uri' as const, uri: imageUri } }
        }
      }))
    });

    const byColumns = applyRetileAnimate(
      stacked,
      [{ path: 'layers.1.designs.layout.columns', values: [27, 30, 33], mode: 'loop' }],
      1,
      3,
      'seed'
    );
    const byLayout = applyRetileAnimate(
      stacked,
      [
        {
          path: 'layers.1.designs.layout',
          values: [
            { style: 'tessellate', columns: 27, angle: 45, jitter: 0.1 },
            { style: 'tessellate', columns: 30, angle: 45, jitter: 0.1 },
            { style: 'tessellate', columns: 33, angle: 45, jitter: 0.1 }
          ],
          mode: 'loop'
        }
      ],
      1,
      3,
      'seed'
    );

    expect(byColumns.layers[1]?.designs.layout).toEqual({
      style: 'tessellate',
      columns: 30,
      angle: 45,
      jitter: 0.1
    });
    expect(byColumns.layers[1]?.designs.layout).toEqual(byLayout.layers[1]?.designs.layout);
    expect(byColumns.layers[0]?.designs.layout).toEqual(stacked.layers[0]?.designs.layout);
    expect(byColumns.layers[2]?.designs.layout).toEqual(stacked.layers[2]?.designs.layout);

    const sceneColumns = generate(byColumns, 'seed', ENGINE_VERSION);
    const sceneLayout = generate(byLayout, 'seed', ENGINE_VERSION);
    expect(sceneColumns.items.map((item) => [item.x, item.y, item.size, item.layer])).toEqual(
      sceneLayout.items.map((item) => [item.x, item.y, item.size, item.layer])
    );
  });

  it('merges a partial layout object at the layout path instead of dropping siblings', () => {
    const animated = applyRetileAnimate(
      recipe(),
      [{ path: 'layers.0.designs.layout', values: [{ columns: 4 }], mode: 'loop' }],
      0,
      1,
      'seed'
    );
    expect(animated.layers[0]?.designs.layout).toEqual({ style: 'tessellate', columns: 4 });
  });

  it('rounds ramp floats onto integer columns so mid-frames stay valid', () => {
    const animated = applyRetileAnimate(
      recipe(),
      [{ path: 'layers.0.designs.layout.columns', from: 2, to: 6, easing: 'linear' }],
      1,
      3,
      'seed'
    );
    expect(animated.layers[0]?.designs.layout).toEqual({ style: 'tessellate', columns: 4 });
  });
});
