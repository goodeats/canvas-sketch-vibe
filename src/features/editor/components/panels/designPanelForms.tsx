import type { ReactNode } from 'react';
import {
  FillDesignPanel,
  RotateDesignPanel,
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
