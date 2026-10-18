import assert from 'node:assert/strict';
import { test } from 'vitest';
import { DEFAULT_IMAGE_GENERATION_MODEL_ID } from './constants.js';
import { parseGenerateImageRequest } from './schemas.js';

test('parseGenerateImageRequest applies default model', () => {
  const parsed = parseGenerateImageRequest({
    prompt: 'A calm geometric lake'
  });

  assert.equal(parsed.modelId, DEFAULT_IMAGE_GENERATION_MODEL_ID);
  assert.equal(parsed.prompt, 'A calm geometric lake');
});

test('parseGenerateImageRequest rejects empty prompt', () => {
  assert.throws(() => parseGenerateImageRequest({ prompt: '   ' }));
});
