import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  resolveFrameSketchBounds,
  resolveFullSketchFrame,
  resolveLayerFrameBasisDimensions,
  resolveLayerFramePixels
} from './frame.js';

describe('frame', () => {
  it('resolveFullSketchFrame returns full canvas box', () => {
    assert.deepEqual(resolveFullSketchFrame(1080, 1920), {
      x: 0,
      y: 0,
      width: 1080,
      height: 1920
    });
  });

  it('resolveLayerFramePixels defaults to 100% frame', () => {
    assert.deepEqual(resolveLayerFramePixels({ canvasWidth: 1080, canvasHeight: 1920 }, {}), {
      x: 0,
      y: 0,
      width: 1080,
      height: 1920
    });
  });

  it('resolveLayerFramePixels converts percent to pixels', () => {
    assert.deepEqual(
      resolveLayerFramePixels(
        { canvasWidth: 1080, canvasHeight: 1920 },
        { frameX: 10, frameY: 25, frameWidth: 50, frameHeight: 50 }
      ),
      { x: 108, y: 480, width: 540, height: 960 }
    );
  });

  it('resolveLayerFramePixels supports negative origin offsets', () => {
    assert.deepEqual(
      resolveLayerFramePixels(
        { canvasWidth: 1080, canvasHeight: 1920 },
        { frameX: -10, frameY: -5, frameWidth: 100, frameHeight: 100 }
      ),
      { x: -108, y: -96, width: 1080, height: 1920 }
    );
  });

  it('resolveLayerFrameBasisDimensions falls back to canvas when frame omitted', () => {
    assert.deepEqual(resolveLayerFrameBasisDimensions({ canvasWidth: 1080, canvasHeight: 1920 }), {
      width: 1080,
      height: 1920
    });
  });

  it('resolveLayerFrameBasisDimensions uses provided layer frame edges', () => {
    assert.deepEqual(
      resolveLayerFrameBasisDimensions(
        { canvasWidth: 1080, canvasHeight: 1920 },
        { width: 540, height: 960 }
      ),
      { width: 540, height: 960 }
    );
  });

  it('resolveFrameSketchBounds converts to centered sketch coords', () => {
    const frame = { x: 270, y: 480, width: 540, height: 960 };
    assert.deepEqual(resolveFrameSketchBounds(frame, 1080, 1920), {
      minX: -270,
      maxX: 270,
      minY: -480,
      maxY: 480
    });
  });
});
