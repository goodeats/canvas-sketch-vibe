import { parseRecipe } from '@canvas-sketch-vibe/triangle-core';
import { describe, expect, it } from 'vitest';
import {
  ensureRetileLayerImage,
  prepareRetileRecipe,
  resolveRetileTargetLayers
} from '../src/tools/retile-gif.js';

const pixelRecipeWithoutImage = {
  schemaVersion: 1,
  name: 'retile-pixel',
  canvas: { width: 64, height: 64, background: '#111111' },
  layers: [
    {
      designs: {
        layout: { style: 'random', count: 2 },
        size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
        palette: ['#ffffff'],
        fill: { basis: 'pixel' }
      }
    }
  ]
};

function stackedPixelRecipe() {
  return parseRecipe({
    schemaVersion: 1,
    name: 'retile-stack',
    canvas: { width: 64, height: 64, background: '#111111' },
    layers: [
      {
        opacity: 1,
        designs: {
          layout: { style: 'tessellate', columns: 4 },
          size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
          palette: ['#ffffff'],
          fill: { basis: 'pixel' },
          image: {
            source: {
              type: 'data-uri',
              uri: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
            }
          }
        }
      },
      {
        opacity: 0.5,
        blend: 'multiply',
        designs: {
          layout: { style: 'grid', columns: 2, rows: 2 },
          size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
          palette: ['#ff00aa'],
          fill: { basis: 'palette-random' }
        }
      },
      {
        designs: {
          layout: { style: 'random', count: 3 },
          size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
          palette: ['#00ffaa'],
          fill: { basis: 'defined', color: '#00ffaa' }
        }
      }
    ]
  });
}

describe('ensureRetileLayerImage', () => {
  it('injects a placeholder so pixel recipes parse without designs.image', () => {
    expect(() => parseRecipe(pixelRecipeWithoutImage)).toThrow(/designs\.image/);
    const filled = ensureRetileLayerImage(pixelRecipeWithoutImage, 0);
    const parsed = parseRecipe(filled);
    expect(parsed.layers[0]?.designs.image?.source.type).toBe('data-uri');
    expect(parsed.layers[0]?.designs.image?.source.uri.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('leaves an existing designs.image alone', () => {
    const withImage = ensureRetileLayerImage(pixelRecipeWithoutImage, 0) as typeof pixelRecipeWithoutImage & {
      layers: Array<{ designs: { image: { source: { uri: string }; fit: string } } }>;
    };
    const uri = withImage.layers[0]!.designs.image.source.uri;
    withImage.layers[0]!.designs.image.fit = 'contain';
    const again = ensureRetileLayerImage(withImage, 0) as typeof withImage;
    expect(again.layers[0]?.designs.image.source.uri).toBe(uri);
    expect(again.layers[0]?.designs.image.fit).toBe('contain');
  });
});

describe('resolveRetileTargetLayers', () => {
  it('defaults to layer 0 and rejects passing both layer and layers', () => {
    expect(resolveRetileTargetLayers({})).toEqual([0]);
    expect(resolveRetileTargetLayers({ layer: 2 })).toEqual([2]);
    expect(resolveRetileTargetLayers({ layers: [0, 2] })).toEqual([0, 2]);
    expect(() => resolveRetileTargetLayers({ layer: 0, layers: [0, 1] })).toThrow(/not both/);
  });
});

describe('prepareRetileRecipe', () => {
  it('drops unlisted layers and copies tessellation onto listed ones', () => {
    const prepared = prepareRetileRecipe(stackedPixelRecipe(), [0, 1]);
    expect(prepared.recipe.layers).toHaveLength(2);
    expect(prepared.injectLayers).toEqual([0, 1]);
    expect(prepared.recipe.layers[0]?.designs.layout).toEqual({
      style: 'tessellate',
      columns: 4
    });
    expect(prepared.recipe.layers[1]?.designs.layout).toEqual({
      style: 'tessellate',
      columns: 4
    });
    expect(prepared.recipe.layers[1]?.opacity).toBe(0.5);
    expect(prepared.recipe.layers[1]?.blend).toBe('multiply');
    expect(prepared.recipe.layers[1]?.designs.fill).toEqual({ basis: 'palette-random' });
  });
});
