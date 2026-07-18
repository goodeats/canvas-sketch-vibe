import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCircumcirclePolygonDocument, buildCircumcirclePolygonShape } from './circumcircle-polygon.js';
import {
  addTemplateLayer,
  createTemplateLayer,
  normalizeTemplateDocument,
  removeTemplateLayer,
  scaleTemplateDocumentLayers
} from './layers.js';

test('normalizeTemplateDocument migrates legacy single-shape JSON', () => {
  const legacy = buildCircumcirclePolygonShape({ sides: 6 });
  const normalized = normalizeTemplateDocument(legacy);

  assert.equal(normalized.layers.length, 1);
  assert.equal(normalized.layers[0]?.sides, 6);
  assert.equal(normalized.activeLayerId, normalized.layers[0]?.id);
});

test('addTemplateLayer appends and selects the new layer', () => {
  const base = buildCircumcirclePolygonDocument({ sides: 3 });
  const next = addTemplateLayer(base, 'Square', buildCircumcirclePolygonShape({ sides: 4 }));

  assert.equal(next.layers.length, 2);
  assert.equal(next.layers[1]?.name, 'Square');
  assert.equal(next.activeLayerId, next.layers[1]?.id);
});

test('removeTemplateLayer keeps at least one layer', () => {
  const doc = buildCircumcirclePolygonDocument({ sides: 3 });
  assert.equal(removeTemplateLayer(doc, doc.layers[0]!.id).layers.length, 1);

  const layered = addTemplateLayer(doc, 'Overlay');
  const overlayId = layered.layers.at(-1)?.id;
  assert.ok(overlayId);
  const removed = removeTemplateLayer(layered, overlayId);
  assert.equal(removed.layers.length, 1);
  assert.equal(removed.activeLayerId, removed.layers[0]?.id);
});

test('scaleTemplateDocumentLayers preserves relative layer sizes', () => {
  const square = createTemplateLayer('Square', buildCircumcirclePolygonShape({ sides: 4, size: 100 }));
  const triangle = createTemplateLayer('Triangle', buildCircumcirclePolygonShape({ sides: 3, size: 50 }));
  const doc = { layers: [square, triangle], activeLayerId: triangle.id };
  const scaled = scaleTemplateDocumentLayers(doc, 200);

  assert.equal(scaled.layers[0]?.size, 200);
  assert.equal(scaled.layers[1]?.size, 100);
});
