import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  applySketchColorAlpha,
  formatSketchColorForInput,
  normalizeSketchColor,
  parseSketchColorFromChannels,
  parseSketchColorInput,
  sketchColorAlphaPercent,
  sketchColorChannelDrafts,
  sketchColorHex6
} from './color.js';

test('normalizeSketchColor accepts 6- and 8-digit hex', () => {
  assert.equal(normalizeSketchColor('#F25F5C'), '#f25f5c');
  assert.equal(normalizeSketchColor('f25f5c'), '#f25f5c');
  assert.equal(normalizeSketchColor('#f25f5c80'), '#f25f5c80');
});

test('parseSketchColorInput supports rgb and hsl', () => {
  assert.deepEqual(parseSketchColorInput('rgb(242, 95, 92)', 'rgb'), {
    r: 242,
    g: 95,
    b: 92,
    a: 1
  });
  const hsl = parseSketchColorInput('hsl(2, 87%, 66%)', 'hsl');
  assert.ok(hsl);
  assert.ok(Math.abs(hsl.r - 244) <= 2);
  assert.ok(Math.abs(hsl.g - 98) <= 2);
  assert.ok(Math.abs(hsl.b - 93) <= 2);
});

test('formatSketchColorForInput switches representations', () => {
  assert.equal(formatSketchColorForInput('#f25f5c', 'hex'), 'F25F5C');
  assert.match(formatSketchColorForInput('#f25f5c', 'rgb'), /^rgb\(/);
  assert.match(formatSketchColorForInput('#f25f5c', 'hsl'), /^hsl\(/);
});

test('sketchColorAlphaPercent reads 8-digit hex', () => {
  assert.equal(sketchColorAlphaPercent('#f25f5c'), 100);
  assert.equal(sketchColorAlphaPercent('#f25f5c80'), 50);
});

test('applySketchColorAlpha writes 8-digit hex when needed', () => {
  assert.equal(applySketchColorAlpha('#f25f5c', 50), '#f25f5c80');
  assert.equal(applySketchColorAlpha('#f25f5c80', 100), '#f25f5c');
});

test('sketchColorHex6 strips alpha for native color input', () => {
  assert.equal(sketchColorHex6('#f25f5c80'), '#f25f5c');
});

test('sketchColorChannelDrafts and parseSketchColorFromChannels round-trip rgb', () => {
  const drafts = sketchColorChannelDrafts('#b5179e');
  assert.equal(drafts.r, '181');
  assert.equal(drafts.g, '23');
  assert.equal(drafts.b, '158');
  const parsed = parseSketchColorFromChannels('rgb', drafts);
  assert.deepEqual(parsed, { r: 181, g: 23, b: 158, a: 1 });
});
