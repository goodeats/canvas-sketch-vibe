import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { parsePersistedSketchDocument } from '@shared/sketch';
import type { PixelSampleBuffer } from '@shared/sketch';
import { resolveTriangleSpecsWithSampleBuffers } from './resolve-triangle-specs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const exampleMosaicPath = path.resolve(
  __dirname,
  '../../../../sketches/examples/example-image-mosaic.json'
);

function solidColorBuffer(width: number, height: number, r: number, g: number, b: number): PixelSampleBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const offset = i * 4;
    data[offset] = r;
    data[offset + 1] = g;
    data[offset + 2] = b;
    data[offset + 3] = 255;
  }
  return { width, height, data };
}

test('resolveTriangleSpecsWithSampleBuffers applies grid pixel colors from sample buffer', () => {
  const sketch = parsePersistedSketchDocument(JSON.parse(readFileSync(exampleMosaicPath, 'utf8')));
  const layerId = sketch.layers?.[0]?.id;

  assert.ok(layerId);

  const sampleBuffers = new Map<string, PixelSampleBuffer>([
    [layerId, solidColorBuffer(1080, 1920, 255, 0, 0)]
  ]);

  const triangles = resolveTriangleSpecsWithSampleBuffers(sketch, sampleBuffers);

  assert.ok(triangles.length > 0);
  assert.equal(triangles[0]?.color, '#ff0000');
  assert.equal(triangles.at(-1)?.color, '#ff0000');
});

test('example-image-mosaic.json preserves sampling fields on reload', () => {
  const sketch = parsePersistedSketchDocument(JSON.parse(readFileSync(exampleMosaicPath, 'utf8')));

  assert.equal(sketch.type, 'imageTriangleMosaic');
  assert.equal(sketch.params.fillBasis, 'pixel');
  assert.equal(sketch.layers?.[0]?.sourceImages?.[0]?.path, 'example-image-mosaic/poster.png');
  assert.equal(sketch.layers?.[0]?.imageFit, 'cover');
});
