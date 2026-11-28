import assert from 'node:assert/strict';
import { RELEASED_ENGINE_VERSIONS } from '@canvas-sketch-vibe/triangle-core/engine-info';
import { test } from 'vitest';
import { engineSupportsTone } from './tone-engine';

test('engineSupportsTone starts at 2.3.0 in the released list', () => {
  assert.equal(engineSupportsTone('2.3.0'), true);
  assert.equal(engineSupportsTone(RELEASED_ENGINE_VERSIONS.at(-1) ?? ''), true);
  assert.equal(engineSupportsTone('2.2.0'), false);
  assert.equal(engineSupportsTone('1.7.0'), false);
  assert.equal(engineSupportsTone('unresolved'), false);
});
