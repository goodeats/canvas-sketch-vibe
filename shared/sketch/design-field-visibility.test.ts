import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatUnit,
  visibleFillFields,
  visibleLayoutFields,
  visibleLineFields,
  visibleRotateFields,
  visibleSizeFields,
  visibleStrokeFields
} from './design-field-visibility.js';

describe('designFieldVisibility', () => {
  it('resolves fill field visibility from basis', () => {
    assert.deepEqual(visibleFillFields({ fillBasis: 'defined' }), {
      definedColor: true,
      opacityRange: true
    });
    assert.deepEqual(visibleFillFields({ fillBasis: 'paletteLoop' }), {
      definedColor: false,
      opacityRange: true
    });
    assert.deepEqual(visibleFillFields({ fillBasis: 'pixel' }), {
      definedColor: false,
      opacityRange: false
    });
  });

  it('resolves stroke field visibility from basis', () => {
    assert.deepEqual(visibleStrokeFields({ strokeBasis: 'defined' }), { definedColor: true });
    assert.deepEqual(visibleStrokeFields({ strokeBasis: 'random' }), { definedColor: false });
  });

  it('resolves rotate field visibility from basis', () => {
    assert.deepEqual(visibleRotateFields({ rotateBasis: 'defined' }), {
      definedRotation: true,
      randomRotationRange: false,
      rotationsList: false
    });
    assert.deepEqual(visibleRotateFields({ rotateBasis: 'random' }), {
      definedRotation: false,
      randomRotationRange: true,
      rotationsList: false
    });
    assert.deepEqual(visibleRotateFields({ rotateBasis: 'visibleLoop' }), {
      definedRotation: false,
      randomRotationRange: false,
      rotationsList: true
    });
  });

  it('resolves layout field visibility from style', () => {
    assert.deepEqual(visibleLayoutFields({ layoutStyle: 'grid' }), { isGrid: true });
    assert.deepEqual(visibleLayoutFields({ layoutStyle: 'random' }), { isGrid: false });
  });

  it('resolves size and line format visibility', () => {
    assert.deepEqual(visibleSizeFields({ sizeFormat: 'percent' }), { isPercent: true, unit: '%' });
    assert.deepEqual(visibleSizeFields({ sizeFormat: 'pixel' }), { isPercent: false, unit: 'px' });
    assert.deepEqual(visibleLineFields({ lineFormat: 'percent' }), { isPercent: true, unit: '%' });
    assert.equal(formatUnit('pixel'), 'px');
  });
});
