import assert from 'node:assert/strict';
import { test } from 'vitest';
import { detectBezierShape, isTeardropDrawSteps, buildTeardropDrawSteps } from './bezier-shapes.js';

test('detectBezierShape recognizes teardrop only', () => {
  const steps = buildTeardropDrawSteps();
  assert.ok(isTeardropDrawSteps(steps));
  assert.equal(
    detectBezierShape({
      kind: 'triangle',
      size: 120,
      inset: 0.5,
      sides: 3,
      rotationDeg: 0,
      steps
    })?.kind,
    'teardrop'
  );
});
