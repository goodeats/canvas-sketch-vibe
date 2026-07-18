import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clampSampleCoords,
  buildColorGrid,
  sampleToHex,
  sketchToSampleCoords,
  type PixelSampleBuffer
} from './image-sample.js';

function solidColorImageData(width: number, height: number, r: number, g: number, b: number): PixelSampleBuffer {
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

describe('imageSample', () => {
  it('sampleToHex reads solid color buffer', () => {
    const imageData = solidColorImageData(4, 4, 255, 128, 0);
    assert.equal(sampleToHex(imageData, 2, 2), '#ff8000');
  });

  it('clampSampleCoords clamps to buffer edges', () => {
    assert.deepEqual(clampSampleCoords(-1, 5, 4, 4), { x: 0, y: 3 });
    assert.deepEqual(clampSampleCoords(10, -2, 4, 4), { x: 3, y: 0 });
  });

  it('sketchToSampleCoords converts centered Y-up to top-left Y-down', () => {
    const frame = { x: 0, y: 0, width: 1080, height: 1920 };
    assert.deepEqual(
      sketchToSampleCoords(0, 0, frame, 1080, 1920),
      { x: 540, y: 960 }
    );
    assert.deepEqual(
      sketchToSampleCoords(-540, 960, frame, 1080, 1920),
      { x: 0, y: 0 }
    );
    assert.deepEqual(
      sketchToSampleCoords(540, -960, frame, 1080, 1920),
      { x: 1080, y: 1920 }
    );
  });

  it('sketchToSampleCoords offsets by partial frame', () => {
    const frame = { x: 108, y: 480, width: 540, height: 960 };
    const coords = sketchToSampleCoords(0, 0, frame, 1080, 1920);
    assert.equal(coords.x, 432);
    assert.equal(coords.y, 480);
  });

  it('buildColorGrid precomputes hex for each grid cell', () => {
    const imageData = solidColorImageData(4, 4, 255, 0, 0);
    const frame = { x: 0, y: 0, width: 4, height: 4 };
    const colors = buildColorGrid({
      sampleBuffer: imageData,
      params: {
        layoutStyle: 'grid',
        layoutRows: 2,
        layoutColumns: 2,
        canvasWidth: 4,
        canvasHeight: 4,
        triangleCount: 1
      },
      frame
    });

    assert.equal(colors.length, 4);
    assert.equal(colors[0], '#ff0000');
    assert.equal(colors[3], '#ff0000');
  });
});
