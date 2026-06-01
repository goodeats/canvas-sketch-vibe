import type { ReactNode } from 'react';
import type { SketchListItem } from '@shared/sketch';
import {
  BackgroundDesignPanel,
  FillDesignPanel,
  FrameDesignPanel,
  LayoutDesignPanel,
  LineDesignPanel,
  RotateDesignPanel,
  SizeDesignPanel,
  StrokeDesignPanel
} from '@/components/sidebar';
import { FrameExportPopover } from './FrameExportPopover';
import { useParamBindings, type ParamsPath } from './useParamBinding';

interface LayerDesignPanelFormProps {
  paramsPrefix: ParamsPath;
  inheritToggle?: ReactNode;
}

export function FillDesignPanelForm({ paramsPrefix, inheritToggle }: LayerDesignPanelFormProps) {
  const p = useParamBindings(paramsPrefix, 'fillBasis', 'fillColor', 'opacityMin', 'opacityMax');

  return (
    <FillDesignPanel
      fillBasis={p.fillBasis.value}
      onFillBasisChange={p.fillBasis.onChange}
      fillColor={p.fillColor.value}
      onFillColorChange={p.fillColor.onChange}
      opacityMin={p.opacityMin.value}
      onOpacityMinChange={p.opacityMin.onChange}
      opacityMax={p.opacityMax.value}
      onOpacityMaxChange={p.opacityMax.onChange}
      inheritToggle={inheritToggle}
    />
  );
}

export function StrokeDesignPanelForm({ paramsPrefix, inheritToggle }: LayerDesignPanelFormProps) {
  const p = useParamBindings(paramsPrefix, 'strokeBasis', 'strokeColor');

  return (
    <StrokeDesignPanel
      strokeBasis={p.strokeBasis.value}
      onStrokeBasisChange={p.strokeBasis.onChange}
      strokeColor={p.strokeColor.value}
      onStrokeColorChange={p.strokeColor.onChange}
      inheritToggle={inheritToggle}
    />
  );
}

export function SizeDesignPanelForm({ paramsPrefix, inheritToggle }: LayerDesignPanelFormProps) {
  const p = useParamBindings(paramsPrefix, 'sizeFormat', 'sizeBasis', 'sizeMin', 'sizeMax', 'spread');

  return (
    <SizeDesignPanel
      sizeFormat={p.sizeFormat.value}
      onSizeFormatChange={p.sizeFormat.onChange}
      sizeBasis={p.sizeBasis.value}
      onSizeBasisChange={p.sizeBasis.onChange}
      sizeMin={p.sizeMin.value}
      onSizeMinChange={p.sizeMin.onChange}
      sizeMax={p.sizeMax.value}
      onSizeMaxChange={p.sizeMax.onChange}
      spread={p.spread.value}
      onSpreadChange={p.spread.onChange}
      inheritToggle={inheritToggle}
    />
  );
}

export function LineDesignPanelForm({ paramsPrefix, inheritToggle }: LayerDesignPanelFormProps) {
  const p = useParamBindings(paramsPrefix, 'lineFormat', 'lineBasis', 'lineWidth');

  return (
    <LineDesignPanel
      lineFormat={p.lineFormat.value}
      onLineFormatChange={p.lineFormat.onChange}
      lineBasis={p.lineBasis.value}
      onLineBasisChange={p.lineBasis.onChange}
      lineWidth={p.lineWidth.value}
      onLineWidthChange={p.lineWidth.onChange}
      inheritToggle={inheritToggle}
    />
  );
}

export function RotateDesignPanelForm({ paramsPrefix, inheritToggle }: LayerDesignPanelFormProps) {
  const p = useParamBindings(
    paramsPrefix,
    'rotateBasis',
    'rotationValue',
    'rotationRange',
    'rotations',
    'tiltRange',
    'depthMin',
    'depthMax'
  );

  return (
    <RotateDesignPanel
      rotateBasis={p.rotateBasis.value}
      onRotateBasisChange={p.rotateBasis.onChange}
      rotationValue={p.rotationValue.value}
      onRotationValueChange={p.rotationValue.onChange}
      rotationRange={p.rotationRange.value}
      onRotationRangeChange={p.rotationRange.onChange}
      rotations={p.rotations.value ?? []}
      onRotationsChange={p.rotations.onChange}
      tiltRange={p.tiltRange.value}
      onTiltRangeChange={p.tiltRange.onChange}
      depthMin={p.depthMin.value}
      onDepthMinChange={p.depthMin.onChange}
      depthMax={p.depthMax.value}
      onDepthMaxChange={p.depthMax.onChange}
      inheritToggle={inheritToggle}
    />
  );
}

export function LayoutDesignPanelForm({ paramsPrefix, inheritToggle }: LayerDesignPanelFormProps) {
  const p = useParamBindings(
    paramsPrefix,
    'layoutStyle',
    'layoutRows',
    'layoutColumns',
    'triangleCount',
    'placementMode',
    'bandCount'
  );

  return (
    <LayoutDesignPanel
      layoutStyle={p.layoutStyle.value}
      onLayoutStyleChange={p.layoutStyle.onChange}
      layoutRows={p.layoutRows.value}
      onLayoutRowsChange={p.layoutRows.onChange}
      layoutColumns={p.layoutColumns.value}
      onLayoutColumnsChange={p.layoutColumns.onChange}
      triangleCount={p.triangleCount.value}
      onTriangleCountChange={p.triangleCount.onChange}
      placementMode={p.placementMode.value}
      onPlacementModeChange={p.placementMode.onChange}
      bandCount={p.bandCount.value}
      onBandCountChange={p.bandCount.onChange}
      inheritToggle={inheritToggle}
    />
  );
}

export function FrameDesignPanelForm({ persistedSketch }: { persistedSketch: SketchListItem | null }) {
  const p = useParamBindings('params', 'canvasWidth', 'canvasHeight');

  return (
    <FrameDesignPanel
      canvasWidth={p.canvasWidth.value}
      onCanvasWidthChange={p.canvasWidth.onChange}
      canvasHeight={p.canvasHeight.value}
      onCanvasHeightChange={p.canvasHeight.onChange}
      exportPopover={<FrameExportPopover persistedSketch={persistedSketch} />}
    />
  );
}

export function BackgroundDesignPanelForm({ isLayered }: { isLayered: boolean }) {
  const p = useParamBindings(
    'params',
    'backgroundTop',
    'backgroundBottom',
    'accentColor',
    'driftSpeed',
    'ambientLight',
    'keyLightIntensity',
    'fillLightIntensity',
    'fogNear',
    'fogFar'
  );

  return (
    <BackgroundDesignPanel
      backgroundTop={p.backgroundTop.value}
      onBackgroundTopChange={p.backgroundTop.onChange}
      backgroundBottom={p.backgroundBottom.value}
      onBackgroundBottomChange={p.backgroundBottom.onChange}
      accentColor={p.accentColor.value}
      onAccentColorChange={p.accentColor.onChange}
      showLayeredControls={isLayered}
      driftSpeed={p.driftSpeed.value}
      onDriftSpeedChange={p.driftSpeed.onChange}
      ambientLight={p.ambientLight.value}
      onAmbientLightChange={p.ambientLight.onChange}
      keyLightIntensity={p.keyLightIntensity.value}
      onKeyLightIntensityChange={p.keyLightIntensity.onChange}
      fillLightIntensity={p.fillLightIntensity.value}
      onFillLightIntensityChange={p.fillLightIntensity.onChange}
      fogNear={p.fogNear.value}
      onFogNearChange={p.fogNear.onChange}
      fogFar={p.fogFar.value}
      onFogFarChange={p.fogFar.onChange}
    />
  );
}
