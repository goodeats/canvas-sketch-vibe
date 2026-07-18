import { describe, expect, it } from 'vitest';
import {
  TEMPLATE_PREVIEW_LINE_WIDTH,
  TEMPLATE_PREVIEW_STROKE_COLOR,
  getTemplateDrawRadius
} from './execute-template-draw';

describe('executeTemplateDraw', () => {
  it('converts size to circumradius via size / sqrt(3)', () => {
    expect(getTemplateDrawRadius(120)).toBeCloseTo(120 / Math.sqrt(3));
  });

  it('uses a fixed black outline with no fill', () => {
    expect(TEMPLATE_PREVIEW_STROKE_COLOR).toBe('#000000');
    expect(TEMPLATE_PREVIEW_LINE_WIDTH).toBe(10);
  });
});
