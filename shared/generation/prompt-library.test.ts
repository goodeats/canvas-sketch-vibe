import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  buildDefaultPromptLibraryName,
  buildPromptLibraryFilename,
  slugifyPromptLibraryName
} from './prompt-library.js';

test('slugifyPromptLibraryName uses hyphens', () => {
  assert.equal(slugifyPromptLibraryName('Warm Sunset Lake'), 'warm-sunset-lake');
  assert.equal(slugifyPromptLibraryName('  A/B test!!  '), 'a-b-test');
});

test('buildDefaultPromptLibraryName derives from prompt first line', () => {
  assert.equal(buildDefaultPromptLibraryName('Calm lake\nsecond line'), 'calm-lake');
});

test('buildPromptLibraryFilename keeps hyphenated stem', () => {
  assert.equal(buildPromptLibraryFilename('warm-sunset-lake', 'image/png'), 'warm-sunset-lake.png');
});
