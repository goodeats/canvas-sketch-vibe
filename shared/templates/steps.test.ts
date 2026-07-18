import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flattenTemplatePathPoints } from './execute-path.js';
import {
  buildPretzelProgressiveDrawSteps,
  buildPretzelStage0DrawSteps,
  buildPretzelTriangleDrawSteps
} from './pretzel-path.js';
import { buildPretzDrawSteps, buildTriangleDrawSteps } from './steps.js';

test('buildPretzDrawSteps matches equilateral triangle steps', () => {
  assert.deepEqual(buildPretzDrawSteps(), buildTriangleDrawSteps(3));
});

test('progressive attempt 1 is only moveTo', () => {
  assert.equal(buildPretzelProgressiveDrawSteps(1).length, 1);
});

test('progressive attempt 6 closes the scaffold triangle', () => {
  const steps = buildPretzelProgressiveDrawSteps(6);
  assert.ok(steps.some((step) => step.type === 'closePath'));
  assert.ok(steps.every((step) => step.type !== 'bezierTo'));
});

test('progressive attempt 12 uses crossing lobes', () => {
  const steps = buildPretzelProgressiveDrawSteps(12);
  assert.equal(steps.filter((step) => step.type === 'bezierTo').length, 4);
});

test('stage helpers map to progressive attempts', () => {
  assert.deepEqual(buildPretzelStage0DrawSteps(), buildPretzelProgressiveDrawSteps(6));
  assert.deepEqual(buildPretzelTriangleDrawSteps(), buildPretzelProgressiveDrawSteps(12));
});

test('flatten closes attempt 12', () => {
  const points = flattenTemplatePathPoints({
    size: 100,
    inset: 0.5,
    rotationDeg: 0,
    steps: buildPretzelTriangleDrawSteps()
  });
  assert.ok(points.length > 20);
  assert.equal(points.at(-1)?.x, points[0]?.x);
});
