import assert from 'node:assert/strict';
import { test } from 'vitest';
import { polygonFlatInset } from './circumcircle-polygon.js';
import { flattenTemplatePathPoints } from './execute-path.js';
import {
  buildDiamondSquareDrawSteps,
  buildDiamondTopSemicircleSteps,
  buildPolygonDrawSteps,
  buildRoundedTriangleDrawSteps,
  buildScallopFlowerDrawSteps,
  buildShieldDrawSteps,
  buildStarDrawSteps,
  buildTeardropDrawSteps,
  diamondSquareHalfDiagonal,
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
    ['teardrop', buildTeardropDrawSteps()]
  ] as const) {
    const points = flattenTemplatePathPoints({ ...baseDoc, inset: 0.5, steps });
    assert.ok(points.length >= 3, `${label} should produce a path`);
    assert.equal(points.at(-1)?.x, points[0]?.x, `${label} should close`);
    assert.ok(
      steps.some((step) => step.type === 'bezierTo'),
      `${label} uses beziers`
    );
  }
});

test('diamond square closes with straight edges only', () => {
  const steps = buildDiamondSquareDrawSteps();
  const points = flattenTemplatePathPoints({ ...baseDoc, inset: 0.5, steps });
  assert.ok(points.length >= 3);
  assert.equal(points.at(-1)?.x, points[0]?.x);
  assert.ok(!steps.some((step) => step.type === 'bezierTo'));
});

test('top semicircle peaks at the diamond top vertex', () => {
  const h = diamondSquareHalfDiagonal();
  const steps = buildDiamondTopSemicircleSteps();
  const points = flattenTemplatePathPoints({ ...baseDoc, inset: 0.5, steps });

  assert.equal(steps[0]?.x, -h);
  assert.equal(steps[0]?.y, 0);
  assert.ok(steps.some((step) => step.type === 'bezierTo'));
  assert.ok(Math.min(...points.map((point) => point.y)) <= -h * 69, 'arc should reach the top vertex height');
});

test('diamond square vertices sit at side ÷ √2 on each axis', () => {
  const side = Math.SQRT2;
  const h = 1;
  const steps = buildDiamondSquareDrawSteps(side);

  assert.equal(steps.length, 5);
  assert.equal(steps[0]?.type, 'moveTo');
  assert.equal(steps[0]?.x, 0);
  assert.equal(steps[0]?.y, h);
  assert.equal(steps[1]?.x, h);
  assert.equal(steps[1]?.y, 0);
  assert.equal(steps[2]?.x, 0);
  assert.equal(steps[2]?.y, -h);
  assert.equal(steps[3]?.x, -h);
  assert.equal(steps[3]?.y, 0);
});

test('scallop flower has one bezier per petal', () => {
  const petals = 8;
  const steps = buildScallopFlowerDrawSteps(petals);
  assert.equal(steps.filter((step) => step.type === 'bezierTo').length, petals);
});
