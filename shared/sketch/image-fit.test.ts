import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveImageDrawRect } from './image-fit.js';

describe('resolveImageDrawRect', () => {
  it('fill stretches image to box', () => {
    assert.deepEqual(
      resolveImageDrawRect({
        boxWidth: 200,
        boxHeight: 100,
        imageWidth: 400,
        imageHeight: 400,
        fit: 'fill'
      }),
      { x: 0, y: 0, width: 200, height: 100 }
    );
  });

  it('contain letterboxes a wide image', () => {
    const rect = resolveImageDrawRect({
      boxWidth: 200,
      boxHeight: 100,
      imageWidth: 400,
      imageHeight: 200,
      fit: 'contain'
    });
    assert.equal(rect.width, 200);
    assert.equal(rect.height, 100);
    assert.equal(rect.x, 0);
    assert.equal(rect.y, 0);
  });

  it('contain letterboxes a tall image', () => {
    const rect = resolveImageDrawRect({
      boxWidth: 200,
      boxHeight: 100,
      imageWidth: 100,
      imageHeight: 200,
      fit: 'contain'
    });
    assert.equal(rect.width, 50);
    assert.equal(rect.height, 100);
    assert.equal(rect.x, 75);
    assert.equal(rect.y, 0);
  });

  it('cover crops a wide image to fill box height', () => {
    const rect = resolveImageDrawRect({
      boxWidth: 200,
      boxHeight: 100,
      imageWidth: 400,
      imageHeight: 200,
      fit: 'cover'
    });
    assert.equal(rect.height, 100);
    assert.equal(rect.width, 200);
    assert.equal(rect.x, 0);
    assert.equal(rect.y, 0);
  });

  it('cover crops a tall image to fill box width', () => {
    const rect = resolveImageDrawRect({
      boxWidth: 200,
      boxHeight: 100,
      imageWidth: 100,
      imageHeight: 400,
      fit: 'cover'
    });
    assert.equal(rect.width, 200);
    assert.equal(rect.height, 800);
    assert.equal(rect.x, 0);
    assert.equal(rect.y, -350);
  });

  it('none centers at intrinsic size', () => {
    assert.deepEqual(
      resolveImageDrawRect({
        boxWidth: 200,
        boxHeight: 100,
        imageWidth: 80,
        imageHeight: 40,
        fit: 'none'
      }),
      { x: 60, y: 30, width: 80, height: 40 }
    );
  });

  it('scale-down uses intrinsic size when image fits', () => {
    assert.deepEqual(
      resolveImageDrawRect({
        boxWidth: 200,
        boxHeight: 100,
        imageWidth: 80,
        imageHeight: 40,
        fit: 'scale-down'
      }),
      { x: 60, y: 30, width: 80, height: 40 }
    );
  });

  it('scale-down shrinks when image exceeds box', () => {
    const rect = resolveImageDrawRect({
      boxWidth: 200,
      boxHeight: 100,
      imageWidth: 400,
      imageHeight: 200,
      fit: 'scale-down'
    });
    assert.equal(rect.width, 200);
    assert.equal(rect.height, 100);
  });
});
