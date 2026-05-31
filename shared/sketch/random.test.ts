import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSeededRandom, hashStringToSeed, randomInRange, resolveTriangleSeed } from './random.js';

test('createSeededRandom is deterministic for the same seed', () => {
  const first = createSeededRandom(42);
  const second = createSeededRandom(42);

  assert.equal(first(), second());
  assert.equal(first(), second());
});

test('createSeededRandom differs across seeds', () => {
  const first = createSeededRandom(1);
  const second = createSeededRandom(2);

  assert.notEqual(first(), second());
});

test('resolveTriangleSeed is stable for the same inputs', () => {
  assert.equal(resolveTriangleSeed('yoyo', 'layer-a', 0), resolveTriangleSeed('yoyo', 'layer-a', 0));
  assert.notEqual(resolveTriangleSeed('yoyo', 'layer-a', 0), resolveTriangleSeed('yoyo', 'layer-a', 1));
});

test('randomInRange stays within bounds', () => {
  const random = createSeededRandom(hashStringToSeed('bounds-test'));

  for (let index = 0; index < 20; index += 1) {
    const value = randomInRange(random, 3, 9);
    assert.ok(value >= 3);
    assert.ok(value <= 9);
  }
});
