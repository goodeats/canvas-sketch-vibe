import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  addPaletteColor,
  movePaletteColor,
  normalizePalette,
  reorderPaletteColor,
  visiblePaletteColorStrings
} from './palette.js';

test('normalizePalette migrates legacy hex strings', () => {
  const palette = normalizePalette(['#ff0000', '#00ff00'], []);
  assert.equal(palette.length, 2);
  assert.equal(palette[0].color, '#ff0000');
  assert.equal(palette[0].visible, true);
});

test('visiblePaletteColorStrings skips hidden swatches', () => {
  const palette = normalizePalette(
    [
      { id: 'a', color: '#ff0000', visible: true },
      { id: 'b', color: '#00ff00', visible: false }
    ],
    []
  );
  assert.deepEqual(visiblePaletteColorStrings(palette), ['#ff0000']);
});

test('reorderPaletteColor swaps neighbors', () => {
  const palette = normalizePalette(['#111111', '#222222', '#333333'], []);
  const reordered = reorderPaletteColor(palette, 1, 1);
  assert.equal(reordered[1].color, '#333333');
  assert.equal(reordered[2].color, '#222222');
});

test('movePaletteColor inserts at target index', () => {
  const palette = normalizePalette(['#111111', '#222222', '#333333'], []);
  const moved = movePaletteColor(palette, 0, 2);
  assert.deepEqual(
    moved.map((entry) => entry.color),
    ['#222222', '#333333', '#111111']
  );
});

test('addPaletteColor appends a swatch', () => {
  const palette = normalizePalette(['#ffffff'], []);
  assert.equal(addPaletteColor(palette).length, 2);
});
