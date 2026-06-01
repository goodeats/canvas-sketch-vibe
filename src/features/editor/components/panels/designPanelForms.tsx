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
import { useParamBinding, type ParamsPath } from './useParamBinding';

interface LayerDesignPanelFormProps {
  paramsPrefix: ParamsPath;
  inheritToggle?: ReactNode;
}

export function FillDesignPanelForm({ paramsPrefix, inheritToggle }: LayerDesignPanelFormProps) {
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

export function StrokeDesignPanelForm({ paramsPrefix, inheritToggle }: LayerDesignPanelFormProps) {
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

export function SizeDesignPanelForm({ paramsPrefix, inheritToggle }: LayerDesignPanelFormProps) {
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

export function LineDesignPanelForm({ paramsPrefix, inheritToggle }: LayerDesignPanelFormProps) {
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

export function RotateDesignPanelForm({ paramsPrefix, inheritToggle }: LayerDesignPanelFormProps) {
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

export function LayoutDesignPanelForm({ paramsPrefix, inheritToggle }: LayerDesignPanelFormProps) {
  const layoutStyle = useParamBinding(paramsPrefix, 'layoutStyle');
  const layoutRows = useParamBinding(paramsPrefix, 'layoutRows');
  const layoutColumns = useParamBinding(paramsPrefix, 'layoutColumns');
  const triangleCount = useParamBinding(paramsPrefix, 'triangleCount');
  const placementMode = useParamBinding(paramsPrefix, 'placementMode');
  const bandCount = useParamBinding(paramsPrefix, 'bandCount');

  return (
    <LayoutDesignPanel
      layoutStyle={layoutStyle.value}
      onLayoutStyleChange={layoutStyle.onChange}
      layoutRows={layoutRows.value}
      onLayoutRowsChange={layoutRows.onChange}
      layoutColumns={layoutColumns.value}
      onLayoutColumnsChange={layoutColumns.onChange}
      triangleCount={triangleCount.value}
      onTriangleCountChange={triangleCount.onChange}
      placementMode={placementMode.value}
      onPlacementModeChange={placementMode.onChange}
      bandCount={bandCount.value}
      onBandCountChange={bandCount.onChange}
      inheritToggle={inheritToggle}
    />
  );
}

export function FrameDesignPanelForm({ selectedSketch }: { selectedSketch: SketchListItem | null }) {
  const canvasWidth = useParamBinding('params', 'canvasWidth');
  const canvasHeight = useParamBinding('params', 'canvasHeight');

  return (
    <FrameDesignPanel
      canvasWidth={canvasWidth.value}
      onCanvasWidthChange={canvasWidth.onChange}
      canvasHeight={canvasHeight.value}
      onCanvasHeightChange={canvasHeight.onChange}
      exportPopover={<FrameExportPopover selectedSketch={selectedSketch} />}
    />
  );
}

export function BackgroundDesignPanelForm({ isLayered }: { isLayered: boolean }) {
  const backgroundTop = useParamBinding('params', 'backgroundTop');
  const backgroundBottom = useParamBinding('params', 'backgroundBottom');
  const accentColor = useParamBinding('params', 'accentColor');
  const driftSpeed = useParamBinding('params', 'driftSpeed');
  const ambientLight = useParamBinding('params', 'ambientLight');
  const keyLightIntensity = useParamBinding('params', 'keyLightIntensity');
  const fillLightIntensity = useParamBinding('params', 'fillLightIntensity');
  const fogNear = useParamBinding('params', 'fogNear');
  const fogFar = useParamBinding('params', 'fogFar');

  return (
    <BackgroundDesignPanel
      backgroundTop={backgroundTop.value}
      onBackgroundTopChange={backgroundTop.onChange}
      backgroundBottom={backgroundBottom.value}
      onBackgroundBottomChange={backgroundBottom.onChange}
      accentColor={accentColor.value}
      onAccentColorChange={accentColor.onChange}
      showLayeredControls={isLayered}
      driftSpeed={driftSpeed.value}
      onDriftSpeedChange={driftSpeed.onChange}
      ambientLight={ambientLight.value}
      onAmbientLightChange={ambientLight.onChange}
      keyLightIntensity={keyLightIntensity.value}
      onKeyLightIntensityChange={keyLightIntensity.onChange}
      fillLightIntensity={fillLightIntensity.value}
      onFillLightIntensityChange={fillLightIntensity.onChange}
      fogNear={fogNear.value}
      onFogNearChange={fogNear.onChange}
      fogFar={fogFar.value}
      onFogFarChange={fogFar.onChange}
    />
  );
}
