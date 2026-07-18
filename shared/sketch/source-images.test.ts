import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addLayerSourceImage,
  legacySourceImageToEntry,
  normalizeLayerSourceImagesOnLayer,
  reorderLayerSourceImage,
  resolveLayerSourceImages,
  visibleLayerSourceImages
} from './source-images.js';
import type { SketchLayer } from './types.js';

describe('sourceImages', () => {
  it('migrates legacy sourceImage to sourceImages', () => {
    const layer: SketchLayer = {
      id: 'l1',
      name: 'Layer',
      visible: true,
      params: {},
      sourceImage: { path: 'a/poster.png', width: 100, height: 200 }
    };

    const normalized = normalizeLayerSourceImagesOnLayer(layer);
    assert.equal(normalized.sourceImage, undefined);
    assert.equal(normalized.sourceImages?.length, 1);
    assert.equal(normalized.sourceImages?.[0]?.path, 'a/poster.png');
    assert.equal(normalized.sourceImages?.[0]?.visible, true);
  });

  it('reorder changes stack order', () => {
    const images = [
      legacySourceImageToEntry({ path: 'a.png', width: 1, height: 1 }),
      legacySourceImageToEntry({ path: 'b.png', width: 1, height: 1 })
    ];
    images[0]!.id = 'a';
    images[1]!.id = 'b';

    const reordered = reorderLayerSourceImage(images, 1, -1);
    assert.equal(reordered[0]?.path, 'b.png');
    assert.equal(reordered[1]?.path, 'a.png');
  });

  it('visibleLayerSourceImages filters hidden entries', () => {
    const images = addLayerSourceImage([], { path: 'a.png', width: 1, height: 1 });
    const hidden = images.map((entry, index) =>
      index === 0 ? { ...entry, visible: false } : entry
    );

    assert.equal(visibleLayerSourceImages(hidden).length, 0);
    assert.equal(resolveLayerSourceImages({ sourceImages: hidden }).length, 1);
  });
});
