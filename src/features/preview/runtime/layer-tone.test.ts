import assert from 'node:assert/strict';
import { applyToneHex, srgb8ToOklab } from '@canvas-sketch-vibe/triangle-core/tone';
import {
  buildSketchDraft,
  defaultTone,
  type PixelSampleBuffer,
  parsePersistedSketchDocument,
  type SketchLayer
} from '@shared/sketch';
import { test } from 'vitest';
import { applyToneToSampledHex, toneMatchesSample } from './layer-image-sample';
import { resolveTriangleSpecsWithSampleBuffers } from './resolve-triangle-specs';

function hexPixel(hex: string) {
  const value = hex.replace('#', '');
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
    a: 255
  };
}

function pixelL(hex: string): number {
  return srgb8ToOklab(hexPixel(hex)).l;
}

function firstLayer(sketch: { layers?: SketchLayer[] }): SketchLayer {
  const layer = sketch.layers?.[0];
  if (!layer) throw new Error('Expected a layer');
  return layer;
}

function firstTriangle<T extends { color: string }>(triangles: T[]): T {
  const triangle = triangles[0];
  if (!triangle) throw new Error('Expected a triangle');
  return triangle;
}

function solidBuffer(width: number, height: number, r: number, g: number, b: number): PixelSampleBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    data[offset] = r;
    data[offset + 1] = g;
    data[offset + 2] = b;
    data[offset + 3] = 255;
  }
  return { width, height, data };
}

test('tone condition matches dark pixels and ignores bright ones', () => {
  const tone = defaultTone();

  assert.equal(toneMatchesSample('#202020', tone), true);
  assert.equal(toneMatchesSample('#f5f5f5', tone), false);
});

test('applyToneToSampledHex uses the sampled pixel lightness and triangle-core maths', () => {
  const tone = defaultTone();
  const expected = applyToneHex('#808080', 'shift', -0.2, pixelL('#202020'));

  assert.equal(applyToneToSampledHex('#808080', tone, '#202020'), expected);
  assert.notEqual(expected, '#808080');
});

test('applyToneToSampledHex leaves unmatched pixels unchanged', () => {
  const tone = defaultTone();

  assert.equal(applyToneToSampledHex('#808080', tone, '#f5f5f5'), '#808080');
});

test('stored layer tone darkens matched sampled fill in the sketch preview', () => {
  const draft = buildSketchDraft('imageTriangleMosaic');
  firstLayer(draft).sourceImages = [
    { id: 'tone-image', path: 'tone/poster.png', width: 2, height: 2, visible: true, opacity: 1 }
  ];
  const darkBuffer = solidBuffer(2, 2, 32, 32, 32);

  const plainSketch = parsePersistedSketchDocument(draft);
  const plain = resolveTriangleSpecsWithSampleBuffers(
    plainSketch,
    new Map([[firstLayer(plainSketch).id, darkBuffer]])
  );

  const tonedSketch = parsePersistedSketchDocument({
    ...draft,
    layers: draft.layers.map((layer) => ({ ...layer, tone: defaultTone() }))
  });
  const toned = resolveTriangleSpecsWithSampleBuffers(
    tonedSketch,
    new Map([[firstLayer(tonedSketch).id, darkBuffer]])
  );

  const plainColor = firstTriangle(plain).color;
  const tonedColor = firstTriangle(toned).color;
  const expected = applyToneHex(plainColor, 'shift', -0.2, pixelL('#202020'));

  assert.equal(tonedColor, expected);
  assert.notEqual(tonedColor, plainColor);
});
