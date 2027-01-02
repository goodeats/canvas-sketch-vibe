import { ENGINE_VERSION, parseRecipe } from '@canvas-sketch-vibe/triangle-core';
import { describe, expect, it } from 'vitest';
import {
  assertRetileCostBudget,
  estimateRetileTriangleFrames,
  RETILE_GIF_MAX_TRIANGLE_FRAMES
} from '../src/retile-cost.js';

const imageUri =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function heavyRecipe() {
  return parseRecipe({
    schemaVersion: 1,
    name: 'heavy',
    canvas: { width: 1024, height: 1024, background: '#111111' },
    layers: [9, 27, 81, 243].map((columns) => ({
      designs: {
        layout: { style: 'tessellate', columns, angle: 45 },
        size: { min: 10, max: 10, format: 'percent', basis: 'canvas-width' },
        palette: ['#ffffff'],
        fill: { basis: 'pixel' },
        image: { source: { type: 'data-uri', uri: imageUri } }
      }
    }))
  });
}

describe('retile cost budget', () => {
  it('rejects the heavy 4-layer 243-column 33-frame removeBackground shape', () => {
    const recipe = heavyRecipe();
    const cost = estimateRetileTriangleFrames({
      recipe,
      frameCount: 33,
      removeBackground: true
    });
    expect(cost).toBeGreaterThan(RETILE_GIF_MAX_TRIANGLE_FRAMES);
    expect(() => assertRetileCostBudget({ recipe, frameCount: 33, removeBackground: true })).toThrow(
      /fewer frames|columns|removeBackground/
    );
  });

  it('uses peak animated columns when estimating', () => {
    const recipe = parseRecipe({
      schemaVersion: 1,
      name: 'breathe',
      canvas: { width: 256, height: 256, background: '#111111' },
      layers: [
        {
          designs: {
            layout: { style: 'tessellate', columns: 9 },
            size: { min: 10, max: 10, format: 'percent', basis: 'canvas-width' },
            palette: ['#ffffff'],
            fill: { basis: 'pixel' },
            image: { source: { type: 'data-uri', uri: imageUri } }
          }
        }
      ]
    });
    const base = estimateRetileTriangleFrames({ recipe, frameCount: 10 });
    const peak = estimateRetileTriangleFrames({
      recipe,
      frameCount: 10,
      animate: [{ path: 'layers.0.designs.layout.columns', values: [9, 81], mode: 'loop' }]
    });
    expect(peak).toBeGreaterThan(base);
    expect(ENGINE_VERSION.length).toBeGreaterThan(0);
  });
});
