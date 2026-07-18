import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { readImageDimensions, readPngDimensions } from './image-dimensions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const posterPath = path.resolve(
  __dirname,
  '../../sketches/assets/example-image-mosaic/poster.png'
);

test('readPngDimensions reads committed poster asset', () => {
  const buffer = readFileSync(posterPath);
  assert.deepEqual(readPngDimensions(buffer), { width: 540, height: 960 });
});

test('readImageDimensions dispatches by mime type', () => {
  const buffer = readFileSync(posterPath);
  assert.deepEqual(readImageDimensions(buffer, 'image/png'), { width: 540, height: 960 });
});
