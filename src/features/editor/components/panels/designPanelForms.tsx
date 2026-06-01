import type { ReactNode } from 'react';
import {
  FillDesignPanel,
  LineDesignPanel,
  RotateDesignPanel,
  SizeDesignPanel,
  StrokeDesignPanel
} from '@/components/sidebar';
import { useParamBinding, type ParamsPath } from './useParamBinding';

interface DesignPanelFormProps {
  paramsPrefix: ParamsPath;
  inheritToggle?: ReactNode;
}

export function FillDesignPanelForm({ paramsPrefix, inheritToggle }: DesignPanelFormProps) {
  const fillBasis = useParamBinding(paramsPrefix, 'fillBasis');
  const fillColor = useParamBinding(paramsPrefix, 'fillColor');
  const opacityMin = useParamBinding(paramsPrefix, 'opacityMin');
  const opacityMax = useParamBinding(paramsPrefix, 'opacityMax');

  return (
    <FillDesignPanel
      fillBasis={fillBasis.value}
      onFillBasisChange={fillBasis.onChange}
      fillColor={fillColor.value}
      onFillColorChange={fillColor.onChange}
      opacityMin={opacityMin.value}
      onOpacityMinChange={opacityMin.onChange}
      opacityMax={opacityMax.value}
      onOpacityMaxChange={opacityMax.onChange}
      inheritToggle={inheritToggle}
    />
  );
}

export function StrokeDesignPanelForm({ paramsPrefix, inheritToggle }: DesignPanelFormProps) {
  const strokeBasis = useParamBinding(paramsPrefix, 'strokeBasis');
  const strokeColor = useParamBinding(paramsPrefix, 'strokeColor');

  return (
    <StrokeDesignPanel
      strokeBasis={strokeBasis.value}
      onStrokeBasisChange={strokeBasis.onChange}
      strokeColor={strokeColor.value}
      onStrokeColorChange={strokeColor.onChange}
      inheritToggle={inheritToggle}
    />
  );
}

export function SizeDesignPanelForm({ paramsPrefix, inheritToggle }: DesignPanelFormProps) {
  const sizeFormat = useParamBinding(paramsPrefix, 'sizeFormat');
  const sizeBasis = useParamBinding(paramsPrefix, 'sizeBasis');
  const sizeMin = useParamBinding(paramsPrefix, 'sizeMin');
  const sizeMax = useParamBinding(paramsPrefix, 'sizeMax');
  const spread = useParamBinding(paramsPrefix, 'spread');

  return (
    <SizeDesignPanel
      sizeFormat={sizeFormat.value}
      onSizeFormatChange={sizeFormat.onChange}
      sizeBasis={sizeBasis.value}
      onSizeBasisChange={sizeBasis.onChange}
      sizeMin={sizeMin.value}
      onSizeMinChange={sizeMin.onChange}
      sizeMax={sizeMax.value}
      onSizeMaxChange={sizeMax.onChange}
      spread={spread.value}
      onSpreadChange={spread.onChange}
      inheritToggle={inheritToggle}
    />
  );
}

export function LineDesignPanelForm({ paramsPrefix, inheritToggle }: DesignPanelFormProps) {
  const lineFormat = useParamBinding(paramsPrefix, 'lineFormat');
  const lineBasis = useParamBinding(paramsPrefix, 'lineBasis');
  const lineWidth = useParamBinding(paramsPrefix, 'lineWidth');

  return (
    <LineDesignPanel
      lineFormat={lineFormat.value}
      onLineFormatChange={lineFormat.onChange}
      lineBasis={lineBasis.value}
      onLineBasisChange={lineBasis.onChange}
      lineWidth={lineWidth.value}
      onLineWidthChange={lineWidth.onChange}
      inheritToggle={inheritToggle}
    />
  );
}

export function RotateDesignPanelForm({ paramsPrefix, inheritToggle }: DesignPanelFormProps) {
  const rotateBasis = useParamBinding(paramsPrefix, 'rotateBasis');
  const rotationValue = useParamBinding(paramsPrefix, 'rotationValue');
  const rotationRange = useParamBinding(paramsPrefix, 'rotationRange');
  const rotations = useParamBinding(paramsPrefix, 'rotations');
  const tiltRange = useParamBinding(paramsPrefix, 'tiltRange');
  const depthMin = useParamBinding(paramsPrefix, 'depthMin');
  const depthMax = useParamBinding(paramsPrefix, 'depthMax');

  return (
    <RotateDesignPanel
      rotateBasis={rotateBasis.value}
      onRotateBasisChange={rotateBasis.onChange}
      rotationValue={rotationValue.value}
      onRotationValueChange={rotationValue.onChange}
      rotationRange={rotationRange.value}
      onRotationRangeChange={rotationRange.onChange}
      rotations={rotations.value ?? []}
      onRotationsChange={rotations.onChange}
      tiltRange={tiltRange.value}
      onTiltRangeChange={tiltRange.onChange}
      depthMin={depthMin.value}
      onDepthMinChange={depthMin.onChange}
      depthMax={depthMax.value}
      onDepthMaxChange={depthMax.onChange}
      inheritToggle={inheritToggle}
    />
  );
}
