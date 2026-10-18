import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  TEMPLATE_PREVIEW_LINE_WIDTH,
  TEMPLATE_PREVIEW_STROKE_COLOR,
  getTemplateDrawRadius
} from './execute-template-draw';

describe('executeTemplateDraw', () => {
  it('converts size to circumradius via size / sqrt(3)', () => {
    assert.ok(Math.abs(getTemplateDrawRadius(120) - 120 / Math.sqrt(3)) < 1e-9);
  });

  it('uses a fixed black outline with no fill', () => {
    assert.equal(TEMPLATE_PREVIEW_STROKE_COLOR, '#000000');
    assert.equal(TEMPLATE_PREVIEW_LINE_WIDTH, 10);
  });
});
