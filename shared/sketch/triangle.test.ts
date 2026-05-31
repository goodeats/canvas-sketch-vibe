import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  distance2D,
  getEquilateralCircumradius,
  getEquilateralTriangleVertices
} from './triangle.js';

test('getEquilateralCircumradius matches side length over sqrt(3)', () => {
  assert.equal(getEquilateralCircumradius(90), 90 / Math.sqrt(3));
});

test('getEquilateralTriangleVertices produces three equal side lengths', () => {
  const sideLength = 120;
  const vertices = getEquilateralTriangleVertices(sideLength);
  const points = [
    [vertices[0], vertices[1]],
    [vertices[3], vertices[4]],
    [vertices[6], vertices[7]]
  ] as const;

  const sides = [
    distance2D(points[0][0], points[0][1], points[1][0], points[1][1]),
    distance2D(points[1][0], points[1][1], points[2][0], points[2][1]),
    distance2D(points[2][0], points[2][1], points[0][0], points[0][1])
  ];

  for (const side of sides) {
    assert.ok(Math.abs(side - sideLength) < 0.001, `expected ${sideLength}, got ${side}`);
  }
});

test('getEquilateralTriangleVertices starts at the top vertex', () => {
  const sideLength = 60;
  const radius = getEquilateralCircumradius(sideLength);
  const vertices = getEquilateralTriangleVertices(sideLength);

  assert.ok(Math.abs(vertices[0]) < 0.001);
  assert.ok(Math.abs(vertices[1] - radius) < 0.001);
});
