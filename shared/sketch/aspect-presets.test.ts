import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { ASPECT_PRESETS, aspectPresetFor, DEFAULT_ASPECT_PRESET } from './aspect-presets.js';
import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH } from './constants.js';

describe('canvas aspect presets', () => {
  it('defaults to 9:16 at the shared 1080×1920 canvas size', () => {
    assert.equal(DEFAULT_ASPECT_PRESET.value, '9:16');
    assert.equal(DEFAULT_ASPECT_PRESET.width, DEFAULT_CANVAS_WIDTH);
    assert.equal(DEFAULT_ASPECT_PRESET.height, DEFAULT_CANVAS_HEIGHT);
  });

  it('matches exact pixel sizes and leaves custom sizes alone', () => {
    assert.equal(aspectPresetFor(DEFAULT_CANVAS_WIDTH, DEFAULT_CANVAS_HEIGHT)?.value, '9:16');
    assert.equal(aspectPresetFor(1080, 1080)?.value, '1:1');
    assert.equal(aspectPresetFor(1920, 1080)?.value, '16:9');
    assert.equal(aspectPresetFor(400, 500), null);
  });

  it('lists common ratios once with positive sizes', () => {
    assert.deepEqual(
      ASPECT_PRESETS.map((preset) => preset.value),
      ['9:16', '1:1', '4:5', '16:9']
    );
    assert.ok(ASPECT_PRESETS.every((preset) => preset.width > 0 && preset.height > 0));
  });
});
