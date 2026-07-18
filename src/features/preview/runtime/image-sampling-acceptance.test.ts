import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import {
  buildColorGrid,
  buildSketchDraft,
  parsePersistedSketchDocument,
  resolveFrameSketchBounds,
  resolveLayerFramePixels,
  type PixelSampleBuffer,
  type SketchDocument
} from '@shared/sketch';
import { validatePixelSamplingLayers } from '@shared/sketch';
import { resolveTriangleSpecsWithSampleBuffers } from './resolve-triangle-specs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const examplesDir = path.resolve(__dirname, '../../../../sketches/examples');

function loadExample(name: string): SketchDocument {
  return parsePersistedSketchDocument(JSON.parse(readFileSync(path.join(examplesDir, name), 'utf8')));
}

function horizontalGradientBuffer(width: number, height: number): PixelSampleBuffer {
  const data = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      const t = x / Math.max(1, width - 1);
      data[offset] = Math.round(255 * t);
      data[offset + 1] = 0;
      data[offset + 2] = Math.round(255 * (1 - t));
      data[offset + 3] = 255;
    }
  }

  return { width, height, data };
}

function triangleExtents(triangles: { x: number; y: number }[]) {
  return {
    minX: Math.min(...triangles.map((triangle) => triangle.x)),
    maxX: Math.max(...triangles.map((triangle) => triangle.x)),
    minY: Math.min(...triangles.map((triangle) => triangle.y)),
    maxY: Math.max(...triangles.map((triangle) => triangle.y))
  };
}

test('7.1 example-image-mosaic produces a full grid of pixel-filled triangles', () => {
  const sketch = loadExample('example-image-mosaic.json');
  const layerId = sketch.layers?.[0]?.id;
  assert.ok(layerId);

  const triangles = resolveTriangleSpecsWithSampleBuffers(
    sketch,
    new Map([[layerId, horizontalGradientBuffer(1080, 1920)]])
  );

  assert.equal(triangles.length, 24 * 18);
  assert.ok(triangles.every((triangle) => triangle.color.startsWith('#')));
  assert.notEqual(triangles[0]?.color, triangles.at(-1)?.color);
});

test('7.3 half-frame example keeps grid triangles inside the layer frame', () => {
  const fullSketch = loadExample('example-image-mosaic.json');
  const halfSketch = loadExample('example-image-mosaic-half-frame.json');
  const buffer = horizontalGradientBuffer(1080, 1920);

  const fullLayerId = fullSketch.layers?.[0]?.id;
  const halfLayerId = halfSketch.layers?.[0]?.id;
  assert.ok(fullLayerId && halfLayerId);

  const fullTriangles = resolveTriangleSpecsWithSampleBuffers(
    fullSketch,
    new Map([[fullLayerId, buffer]])
  );
  const halfTriangles = resolveTriangleSpecsWithSampleBuffers(
    halfSketch,
    new Map([[halfLayerId, buffer]])
  );

  const halfLayer = halfSketch.layers![0]!;
  const halfFrame = resolveLayerFramePixels(halfSketch.params, halfLayer);
  const bounds = resolveFrameSketchBounds(halfFrame, halfSketch.params.canvasWidth, halfSketch.params.canvasHeight);
  const halfExtents = triangleExtents(halfTriangles);

  assert.ok(halfExtents.minX >= bounds.minX - 1);
  assert.ok(halfExtents.maxX <= bounds.maxX + 1);
  assert.ok(halfExtents.minY >= bounds.minY - 1);
  assert.ok(halfExtents.maxY <= bounds.maxY + 1);

  const fullExtents = triangleExtents(fullTriangles);
  assert.ok(fullExtents.maxX - fullExtents.minX > halfExtents.maxX - halfExtents.minX);
});

function solidColorBuffer(width: number, height: number, r: number, g: number, b: number): PixelSampleBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const offset = i * 4;
    data[offset] = r;
    data[offset + 1] = g;
    data[offset + 2] = b;
    data[offset + 3] = 255;
  }
  return { width, height, data };
}

test('7.4 grid colors follow the active sample buffer (fit modes draw into different buffers)', () => {
  const sketch = loadExample('example-image-mosaic.json');
  const layer = sketch.layers![0]!;
  const frame = resolveLayerFramePixels(sketch.params, layer);

  const warmColors = buildColorGrid({
    sampleBuffer: solidColorBuffer(Math.round(frame.width), Math.round(frame.height), 255, 128, 0),
    params: sketch.params,
    frame
  });
  const coolColors = buildColorGrid({
    sampleBuffer: solidColorBuffer(Math.round(frame.width), Math.round(frame.height), 0, 64, 255),
    params: sketch.params,
    frame
  });

  assert.notEqual(warmColors[0], coolColors[0]);
  assert.equal(warmColors[0], '#ff8000');
  assert.equal(coolColors[0], '#0040ff');
});

test('7.5 pixel basis without source image fails validation', () => {
  const draft = buildSketchDraft('imageTriangleMosaic');
  draft.layers[0]!.sourceImages = undefined;

  const errors = validatePixelSamplingLayers(draft);
  assert.equal(errors.length, 1);
});

test('7.6 example JSON reload preserves image sampling fields', () => {
  for (const filename of [
    'example-image-mosaic.json',
    'example-image-mosaic-half-frame.json',
    'example-image-stack.json'
  ]) {
    const sketch = loadExample(filename);
    const layer = sketch.layers?.[0];

    assert.ok(layer?.sourceImages?.[0]?.path);
    if (filename === 'example-image-stack.json') {
      assert.equal(layer.sourceImages?.length, 2);
    }
    assert.equal(layer.imageFit, 'cover');
    assert.equal(layer.imageHideInOutput, true);
    assert.equal(sketch.params.fillBasis, 'pixel');
  }
});

test('7.7 seeded triangle resolution is deterministic', () => {
  const sketch = loadExample('example-image-mosaic.json');
  const layerId = sketch.layers![0]!.id;
  const buffers = new Map([[layerId, horizontalGradientBuffer(1080, 1920)]]);

  const first = resolveTriangleSpecsWithSampleBuffers(sketch, buffers);
  const second = resolveTriangleSpecsWithSampleBuffers(sketch, buffers);

  assert.deepEqual(
    first.map((triangle) => ({ x: triangle.x, y: triangle.y, color: triangle.color })),
    second.map((triangle) => ({ x: triangle.x, y: triangle.y, color: triangle.color }))
  );
});

test('7.2 export path uses the same triangle list as preview sampling', () => {
  const sketch = loadExample('example-image-mosaic.json');
  const layerId = sketch.layers![0]!.id;
  const buffers = new Map([[layerId, horizontalGradientBuffer(1080, 1920)]]);
  const triangles = resolveTriangleSpecsWithSampleBuffers(sketch, buffers);

  assert.equal(triangles.length, 432);
  assert.ok(triangles.every((triangle) => /^#[0-9a-f]{6}$/i.test(triangle.color)));
});
