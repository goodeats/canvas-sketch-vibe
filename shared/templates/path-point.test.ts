import { describe, expect, it } from 'vitest';
import { addPoint, edgeUnit, lerpPoint, offsetFromEdge, outwardNormal, scalePoint } from './path-point.js';

function expectPoint(actual: { x: number; y: number }, x: number, y: number) {
  expect(actual.x).toBeCloseTo(x, 10);
  expect(actual.y).toBeCloseTo(y, 10);
}

describe('lerpPoint', () => {
  it('interpolates between two points', () => {
    // lerpPoint({0,0}, {10,20}, 0) → (0,0)
    expectPoint(lerpPoint({ x: 0, y: 0 }, { x: 10, y: 20 }, 0), 0, 0);
    
    // lerpPoint({0,0}, {10,20}, 1) → (10,20)
    expectPoint(lerpPoint({ x: 0, y: 0 }, { x: 10, y: 20 }, 1), 10, 20);
    
    // lerpPoint({0,0}, {10,20}, 0.5) → (5,10)
    expectPoint(lerpPoint({ x: 0, y: 0 }, { x: 10, y: 20 }, 0.5), 5, 10);
    
    // lerpPoint({0,0}, {10,20}, 2) → (20,40)
    expectPoint(lerpPoint({ x: 0, y: 0 }, { x: 10, y: 20 }, 2), 20, 40);
    
    // lerpPoint({0,0}, {10,20}, -1) → (-10,-20)
    expectPoint(lerpPoint({ x: 0, y: 0 }, { x: 10, y: 20 }, -1), -10, -20);
  });
});

describe('addPoint', () => {
  it('adds two points', () => {
    // addPoint({1,2},{3,-5}) → (4,-3)
    expectPoint(addPoint({ x: 1, y: 2 }, { x: 3, y: -5 }), 4, -3);
  });
});

describe('scalePoint', () => {
  it('scales a point', () => {
    // scalePoint({2,-3}, 3) → (6,-9)
    expectPoint(scalePoint({ x: 2, y: -3 }, 3), 6, -9);
    
    // scalePoint({2,-3}, 0) → (0,0)
    expectPoint(scalePoint({ x: 2, y: -3 }, 0), 0, 0);
  });
});

describe('edgeUnit', () => {
  it('calculates unit vector from one point to another', () => {
    // edgeUnit({0,0},{3,4}) → (0.6,0.8)
    expectPoint(edgeUnit({ x: 0, y: 0 }, { x: 3, y: 4 }), 0.6, 0.8);
    
    // edgeUnit({1,1},{1,1}) (zero length) → (0,0) and both values are finite (not NaN)
    const result = edgeUnit({ x: 1, y: 1 }, { x: 1, y: 1 });
    expectPoint(result, 0, 0);
    expect(Number.isFinite(result.x)).toBe(true);
    expect(Number.isFinite(result.y)).toBe(true);
  });
});

describe('outwardNormal', () => {
  it('calculates outward normal for an edge', () => {
    // outwardNormal({0,0},{3,4}) → (0.8,-0.6)
    expectPoint(outwardNormal({ x: 0, y: 0 }, { x: 3, y: 4 }), 0.8, -0.6);
    
    // outwardNormal({0,0},{10,0}) → (0,-1)
    expectPoint(outwardNormal({ x: 0, y: 0 }, { x: 10, y: 0 },), 0, -1);
    
    // Assert the normal is perpendicular to the edge: dot product with the edge direction is ≈ 0
    const from = { x: 0, y: 0 };
    const to = { x: 3, y: 4 };
    const edge = edgeUnit(from, to);
    const normal = outwardNormal(from, to);
    
    // Dot product should be close to zero (perpendicular vectors)
    const dotProduct = edge.x * normal.x + edge.y * normal.y;
    expect(dotProduct).toBeCloseTo(0, 10);
  });
});

describe('offsetFromEdge', () => {
  it('calculates offset from an edge', () => {
    // offsetFromEdge({0,0},{10,0}, 3, 2) → (3,-2)
    expectPoint(offsetFromEdge({ x: 0, y: 0 }, { x: 10, y: 0 }, 3, 2), 3, -2);
    
    // offsetFromEdge({0,0},{3,4}, 5, 10) → (11,-2)
    expectPoint(offsetFromEdge({ x: 0, y: 0 }, { x: 3, y: 4 }, 5, 10), 11, -2);
    
    // along = 0, outward = 0 returns from
    expectPoint(offsetFromEdge({ x: 1, y: 2 }, { x: 3, y: 4 }, 0, 0), 1, 2);
  });
});