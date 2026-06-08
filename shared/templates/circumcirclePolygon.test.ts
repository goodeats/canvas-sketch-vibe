import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flattenTemplatePathPoints } from './executePath.js';
import {
  buildCircumcirclePolygonDocument,
  buildCircumcirclePolygonShape,
  isCircumcirclePolygonSteps,
  polygonBowOffset,
  polygonFlatInset,
  retargetCircumcircleSides
} from './circumcirclePolygon.js';
import { templateLayerDrawParams } from './layers.js';

test('polygonFlatInset matches cos(pi/sides)', () => {
  assert.ok(Math.abs(polygonFlatInset(3) - 0.5) < 1e-9);
  assert.ok(Math.abs(polygonFlatInset(6) - Math.sqrt(3) / 2) < 1e-9);
  assert.ok(Math.abs(polygonFlatInset(8) - Math.cos(Math.PI / 8)) < 1e-9);
});

test('buildCircumcirclePolygonDocument defaults to flat inset per sides', () => {
  const doc = buildCircumcirclePolygonDocument({ sides: 6 });
  const layer = doc.layers[0]!;

  assert.equal(layer.sides, 6);
  assert.ok(Math.abs(layer.inset - polygonFlatInset(6)) < 1e-9);
  assert.equal(layer.steps.length, 6 * 4 + 1);
});

test('bow offset adjusts inset relative to flat', () => {
  const shape = buildCircumcirclePolygonShape({ sides: 3, bow: 0.12 });
  assert.ok(Math.abs(shape.inset - 0.62) < 1e-9);
  assert.ok(Math.abs(polygonBowOffset(3, shape.inset) - 0.12) < 1e-9);
});

test('retargetCircumcircleSides preserves bow when sides changes', () => {
  const triangle = buildCircumcirclePolygonShape({ sides: 3, bow: 0.12 });
  const hex = retargetCircumcircleSides(triangle, 6);

  assert.equal(hex.sides, 6);
  assert.ok(Math.abs(polygonBowOffset(6, hex.inset) - 0.12) < 1e-9);
  assert.ok(Math.abs(hex.inset - (polygonFlatInset(6) + 0.12)) < 1e-9);
});

test('flat hexagon has six equal edge lengths', () => {
  const layer = buildCircumcirclePolygonShape({ sides: 6 });
  const points = flattenTemplatePathPoints(templateLayerDrawParams(layer));
  const edges: number[] = [];

  for (let i = 0; i < 6; i++) {
    const a = points[i * 2]!;
    const b = points[i * 2 + 1]!;
    edges.push(Math.hypot(b.x - a.x, b.y - a.y));
  }

  const first = edges[0]!;
  for (const edge of edges) {
    assert.ok(Math.abs(edge - first) < 0.05, 'hexagon edges should be near-equal length');
  }
});

test('isCircumcirclePolygonSteps detects standard polygon walks', () => {
  const shape = buildCircumcirclePolygonShape({ sides: 5 });
  assert.equal(isCircumcirclePolygonSteps(shape.steps, 5), true);
  assert.equal(isCircumcirclePolygonSteps(shape.steps, 6), false);
});
