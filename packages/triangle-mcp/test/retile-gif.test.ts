import { parseRecipe } from '@canvas-sketch-vibe/triangle-core';
import { describe, expect, it } from 'vitest';
import { ensureRetileLayerImage } from '../src/tools/retile-gif.js';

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
