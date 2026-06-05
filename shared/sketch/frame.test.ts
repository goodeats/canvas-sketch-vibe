import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveFullSketchFrame, resolveLayerFramePixels } from './frame.js';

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
    assert.deepEqual(
      resolveLayerFramePixels({ canvasWidth: 1080, canvasHeight: 1920 }, {}),
      { x: 0, y: 0, width: 1080, height: 1920 }
    );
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
});
