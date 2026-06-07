import { isArrayRotateBasis } from './rotate.js';
import type { FillBasis, LineFormat, RotateBasis, SizeFormat, SketchParams, StrokeBasis } from './types.js';

export interface FillFieldVisibility {
  definedColor: boolean;
  opacityRange: boolean;
}

export function visibleFillFields(params: Pick<SketchParams, 'fillBasis'>): FillFieldVisibility {
  return {
    definedColor: params.fillBasis === 'defined',
    opacityRange: params.fillBasis !== 'pixel'
  };
}

export interface StrokeFieldVisibility {
  definedColor: boolean;
}

export function visibleStrokeFields(params: Pick<SketchParams, 'strokeBasis'>): StrokeFieldVisibility {
  return {
    definedColor: params.strokeBasis === 'defined'
  };
}

export interface RotateFieldVisibility {
  definedRotation: boolean;
  randomRotationRange: boolean;
  rotationsList: boolean;
}

export function visibleRotateFields(params: Pick<SketchParams, 'rotateBasis'>): RotateFieldVisibility {
  return {
    definedRotation: params.rotateBasis === 'defined',
    randomRotationRange: params.rotateBasis === 'random',
    rotationsList: isArrayRotateBasis(params.rotateBasis)
  };
}

export interface LayoutFieldVisibility {
  isGrid: boolean;
}

export function visibleLayoutFields(params: Pick<SketchParams, 'layoutStyle'>): LayoutFieldVisibility {
  return {
    isGrid: params.layoutStyle === 'grid'
  };
}

export interface FormatFieldVisibility {
  isPercent: boolean;
  unit: '%' | 'px';
}

export function visibleSizeFields(params: Pick<SketchParams, 'sizeFormat'>): FormatFieldVisibility {
  return {
    isPercent: params.sizeFormat === 'percent',
    unit: params.sizeFormat === 'percent' ? '%' : 'px'
  };
}

export function visibleLineFields(params: Pick<SketchParams, 'lineFormat'>): FormatFieldVisibility {
  return {
    isPercent: params.lineFormat === 'percent',
    unit: params.lineFormat === 'percent' ? '%' : 'px'
  };
}

export function isPercentFormat(format: SizeFormat | LineFormat): boolean {
  return format === 'percent';
}

export function formatUnit(format: SizeFormat | LineFormat): '%' | 'px' {
  return isPercentFormat(format) ? '%' : 'px';
}

/** Reserved for future pixel-fill basis on image layers. */
export function visibleFillFieldsForBasis(fillBasis: FillBasis): FillFieldVisibility {
  return visibleFillFields({ fillBasis });
}

export function visibleStrokeFieldsForBasis(strokeBasis: StrokeBasis): StrokeFieldVisibility {
  return visibleStrokeFields({ strokeBasis });
}

export function visibleRotateFieldsForBasis(rotateBasis: RotateBasis): RotateFieldVisibility {
  return visibleRotateFields({ rotateBasis });
}
