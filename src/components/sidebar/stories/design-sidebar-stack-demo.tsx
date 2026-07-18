import { useState } from 'react';
import {
  paletteFromColors,
  type FillBasis,
  type LayoutStyle,
  type PlacementMode,
  type RotateBasis,
  type RotationEntry,
  type SizeFormat,
  type StrokeBasis
} from '@shared/sketch';
import { SidebarInheritToggle } from '../fields/sidebar-inherit-toggle';
import { BackgroundDesignPanel } from '../design-types/background-design-panel';
import { FillDesignPanel } from '../design-types/fill-design-panel';
import { FrameDesignPanel } from '../design-types/frame-design-panel';
import { LayoutDesignPanel } from '../design-types/layout-design-panel';
import { LineDesignPanel } from '../design-types/line-design-panel';
import { PaletteDesignPanel } from '../design-types/palette-design-panel';
import { RotateDesignPanel } from '../design-types/rotate-design-panel';
import { SizeDesignPanel } from '../design-types/size-design-panel';
import { StrokeDesignPanel } from '../design-types/stroke-design-panel';
import { SidebarPanelStack } from '../shell/sidebar-panel-stack';

export interface DesignSidebarStackDemoProps {
  showLayeredBackground?: boolean;
}

/** Interactive full inspector stack in registry order — shared by overview and design-type stories. */
export function DesignSidebarStackDemo({ showLayeredBackground = true }: DesignSidebarStackDemoProps) {
  const [palette, setPalette] = useState(paletteFromColors(['#ff6b35', '#004e89', '#f7f2ea']));
  const [fillBasis, setFillBasis] = useState<FillBasis>('paletteLoop');
  const [strokeBasis, setStrokeBasis] = useState<StrokeBasis>('defined');
  const [rotateBasis, setRotateBasis] = useState<RotateBasis>('visibleLoop');
  const [rotations, setRotations] = useState<RotationEntry[]>(['N', 30, 'E']);
  const [sizeFormat, setSizeFormat] = useState<SizeFormat>('percent');
  const [sizeMin, setSizeMin] = useState(8);
  const [sizeMax, setSizeMax] = useState(14);
  const [spread, setSpread] = useState(1);
  const [lineWidth, setLineWidth] = useState(0.5);
  const [layoutStyle, setLayoutStyle] = useState<LayoutStyle>('random');
  const [triangleCount, setTriangleCount] = useState(180);
  const [placementMode, setPlacementMode] = useState<PlacementMode>('scatter');
  const [bandCount, setBandCount] = useState(4);
  const [canvasWidth, setCanvasWidth] = useState(1080);
  const [canvasHeight, setCanvasHeight] = useState(1920);
  const [bgTop, setBgTop] = useState('#120f1c');
  const [bgBottom, setBgBottom] = useState('#1a1628');
  const [accentColor, setAccentColor] = useState('#ff6b35');
  const [inherited, setInherited] = useState(false);
  const inheritToggle = <SidebarInheritToggle inherited={inherited} onToggle={setInherited} />;

  return (
    <SidebarPanelStack>
      <FrameDesignPanel
        canvasWidth={canvasWidth}
        onCanvasWidthChange={setCanvasWidth}
        canvasHeight={canvasHeight}
        onCanvasHeightChange={setCanvasHeight}
      />

      <LayoutDesignPanel
        layoutStyle={layoutStyle}
        onLayoutStyleChange={setLayoutStyle}
        layoutRows={8}
        onLayoutRowsChange={() => undefined}
        layoutColumns={12}
        onLayoutColumnsChange={() => undefined}
        triangleCount={triangleCount}
        onTriangleCountChange={setTriangleCount}
        placementMode={placementMode}
        onPlacementModeChange={setPlacementMode}
        bandCount={bandCount}
        onBandCountChange={setBandCount}
        inheritToggle={inheritToggle}
      />

      <SizeDesignPanel
        sizeFormat={sizeFormat}
        onSizeFormatChange={setSizeFormat}
        sizeBasis="canvasWidth"
        onSizeBasisChange={() => undefined}
        sizeMin={sizeMin}
        onSizeMinChange={setSizeMin}
        sizeMax={sizeMax}
        onSizeMaxChange={setSizeMax}
        spread={spread}
        onSpreadChange={setSpread}
        inheritToggle={inheritToggle}
      />

      <PaletteDesignPanel palette={palette} onPaletteChange={setPalette} inheritToggle={inheritToggle} />

      <FillDesignPanel
        fillBasis={fillBasis}
        onFillBasisChange={setFillBasis}
        fillColor="#ff6b35"
        onFillColorChange={() => undefined}
        opacityMin={0.85}
        onOpacityMinChange={() => undefined}
        opacityMax={1}
        onOpacityMaxChange={() => undefined}
        inheritToggle={inheritToggle}
      />

      <StrokeDesignPanel
        strokeBasis={strokeBasis}
        onStrokeBasisChange={setStrokeBasis}
        strokeColor="#120f1c"
        onStrokeColorChange={() => undefined}
        inheritToggle={inheritToggle}
      />

      <LineDesignPanel
        lineFormat="percent"
        onLineFormatChange={() => undefined}
        lineBasis="canvasWidth"
        onLineBasisChange={() => undefined}
        lineWidth={lineWidth}
        onLineWidthChange={setLineWidth}
        inheritToggle={inheritToggle}
      />

      <RotateDesignPanel
        rotateBasis={rotateBasis}
        onRotateBasisChange={setRotateBasis}
        rotationValue={45}
        onRotationValueChange={() => undefined}
        rotationRange={180}
        onRotationRangeChange={() => undefined}
        rotations={rotations}
        onRotationsChange={setRotations}
        tiltRange={0}
        onTiltRangeChange={() => undefined}
        depthMin={-40}
        onDepthMinChange={() => undefined}
        depthMax={40}
        onDepthMaxChange={() => undefined}
        inheritToggle={inheritToggle}
      />

      <BackgroundDesignPanel
        backgroundTop={bgTop}
        onBackgroundTopChange={setBgTop}
        backgroundBottom={bgBottom}
        onBackgroundBottomChange={setBgBottom}
        accentColor={accentColor}
        onAccentColorChange={setAccentColor}
        showLayeredControls={showLayeredBackground}
        driftSpeed={0.0002}
        onDriftSpeedChange={() => undefined}
        ambientLight={0.4}
        onAmbientLightChange={() => undefined}
        keyLightIntensity={1}
        onKeyLightIntensityChange={() => undefined}
        fillLightIntensity={0.5}
        onFillLightIntensityChange={() => undefined}
        fogNear={10}
        onFogNearChange={() => undefined}
        fogFar={80}
        onFogFarChange={() => undefined}
      />
    </SidebarPanelStack>
  );
}
