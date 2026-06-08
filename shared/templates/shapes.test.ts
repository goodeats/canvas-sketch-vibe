import assert from 'node:assert/strict';
import { test } from 'node:test';
import { polygonFlatInset } from './circumcirclePolygon.js';
import { flattenTemplatePathPoints } from './executePath.js';
import {
  buildHeartDrawSteps,
  buildPolygonDrawSteps,
  buildRoundedTriangleDrawSteps,
  buildScallopFlowerDrawSteps,
  buildShieldDrawSteps,
  buildStarDrawSteps,
  buildTeardropDrawSteps,
  starInnerFactor
} from './shapes.js';

const baseDoc = {
  size: 120,
  rotationDeg: 0
};

function assertClosedPath(
  steps: ReturnType<typeof buildPolygonDrawSteps>,
  sides: number,
  label: string
): void {
  const points = flattenTemplatePathPoints({
    ...baseDoc,
    inset: polygonFlatInset(sides),
    steps
  });
  assert.ok(points.length >= 3, `${label} should produce a path`);
  assert.equal(points.at(-1)?.x, points[0]?.x, `${label} should close`);
  assert.equal(points.at(-1)?.y, points[0]?.y, `${label} should close`);
}

test('polygon builders close for 3, 5, and 6 sides', () => {
  assertClosedPath(buildPolygonDrawSteps(3), 3, 'triangle');
  assertClosedPath(buildPolygonDrawSteps(5), 5, 'pentagon');
  assertClosedPath(buildPolygonDrawSteps(6), 6, 'hexagon');
});

test('star builders close with bezier-free circumcircle alternation', () => {
  const five = buildStarDrawSteps(5, starInnerFactor(5));
  assert.equal(five.filter((step) => step.type === 'bezierTo').length, 0);
  const fivePoints = flattenTemplatePathPoints({
    ...baseDoc,
    inset: starInnerFactor(5),
    steps: five
  });
  assert.equal(fivePoints.at(-1)?.x, fivePoints[0]?.x, 'five-point star should close');

  const six = buildStarDrawSteps(6, starInnerFactor(6));
  const sixPoints = flattenTemplatePathPoints({
    ...baseDoc,
    inset: starInnerFactor(6),
    steps: six
  });
  assert.equal(sixPoints.at(-1)?.x, sixPoints[0]?.x, 'six-point star should close');
});

test('absolute bezier shapes close', () => {
  for (const [label, steps] of [
    ['rounded triangle', buildRoundedTriangleDrawSteps()],
    ['shield', buildShieldDrawSteps()],
    ['scallop flower', buildScallopFlowerDrawSteps(8)],
    ['teardrop', buildTeardropDrawSteps()],
    ['heart', buildHeartDrawSteps()]
  ] as const) {
    const points = flattenTemplatePathPoints({ ...baseDoc, inset: 0.5, steps });
    assert.ok(points.length >= 3, `${label} should produce a path`);
    assert.equal(points.at(-1)?.x, points[0]?.x, `${label} should close`);
    assert.ok(steps.some((step) => step.type === 'bezierTo'), `${label} uses beziers`);
  }
});

test('scallop flower has one bezier per petal', () => {
  const petals = 8;
  const steps = buildScallopFlowerDrawSteps(petals);
  assert.equal(steps.filter((step) => step.type === 'bezierTo').length, petals);
});
