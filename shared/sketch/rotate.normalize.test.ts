import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatRotationEntry,
  normalizeRotationEntry,
  resolveRotationEntryRadians
} from './rotate.js';

test('normalizeRotationEntry accepts compass strings and numbers', () => {
  assert.equal(normalizeRotationEntry('NE'), 'NE');
  assert.equal(normalizeRotationEntry(45), 45);
  assert.equal(normalizeRotationEntry('45'), 45);
  assert.equal(normalizeRotationEntry('invalid'), null);
});

test('resolveRotationEntryRadians converts compass and degrees', () => {
  assert.equal(resolveRotationEntryRadians('NE'), 0.25 * Math.PI);
  assert.equal(resolveRotationEntryRadians(90), Math.PI / 2);
});

test('formatRotationEntry renders compass and degree labels', () => {
  assert.equal(formatRotationEntry('SW'), 'SW');
  assert.equal(formatRotationEntry(30), '30°');
});
