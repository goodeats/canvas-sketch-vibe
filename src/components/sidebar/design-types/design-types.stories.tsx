import {
  type FillBasis,
  type LayoutStyle,
  type LineBasis,
  type LineFormat,
  type PlacementMode,
  paletteFromColors,
  type RotateBasis,
  type RotationEntry,
  type SizeBasis,
  type SizeFormat,
  type StrokeBasis
} from '@shared/sketch';
import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { BackgroundDesignPanel } from '../design-types/background-design-panel';
import { FillDesignPanel } from '../design-types/fill-design-panel';
import { FrameDesignPanel } from '../design-types/frame-design-panel';
import { LayoutDesignPanel } from '../design-types/layout-design-panel';
import { LineDesignPanel } from '../design-types/line-design-panel';
import { PaletteDesignPanel } from '../design-types/palette-design-panel';
import { RotateDesignPanel } from '../design-types/rotate-design-panel';
import { SizeDesignPanel } from '../design-types/size-design-panel';
import { StrokeDesignPanel } from '../design-types/stroke-design-panel';
import { SidebarInheritToggle } from '../fields/sidebar-inherit-toggle';
import { panelStackDecorator } from '../stories/decorators';
import { DesignSidebarStackDemo } from '../stories/design-sidebar-stack-demo';

const meta = {
  title: 'Sidebar/Design Types',
  decorators: [panelStackDecorator],
  parameters: {
    layout: 'centered'
  }
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

function InheritToggleDemo() {
  const [inherited, setInherited] = useState(false);
  return <SidebarInheritToggle inherited={inherited} onToggle={setInherited} />;
}

export const Palette: Story = {
  render: function Render() {
    const [palette, setPalette] = useState(paletteFromColors(['#ff6b35', '#004e89', '#f7f2ea', '#1a936f']));
    return (
      <PaletteDesignPanel
        palette={palette}
        onPaletteChange={setPalette}
        inheritToggle={<InheritToggleDemo />}
      />
    );
  }
};

export const Fill: Story = {
  render: function Render() {
    const [fillBasis, setFillBasis] = useState<FillBasis>('paletteLoop');
    const [fillColor, setFillColor] = useState('#ff6b35');
    const [opacityMin, setOpacityMin] = useState(0.85);
    const [opacityMax, setOpacityMax] = useState(1);

    return (
      <FillDesignPanel
        fillBasis={fillBasis}
        onFillBasisChange={setFillBasis}
        fillColor={fillColor}
        onFillColorChange={setFillColor}
        opacityMin={opacityMin}
        onOpacityMinChange={setOpacityMin}
        opacityMax={opacityMax}
        onOpacityMaxChange={setOpacityMax}
        inheritToggle={<InheritToggleDemo />}
      />
    );
  }
};

export const Stroke: Story = {
  render: function Render() {
    const [strokeBasis, setStrokeBasis] = useState<StrokeBasis>('defined');
    const [strokeColor, setStrokeColor] = useState('#120f1c');

    return (
      <StrokeDesignPanel
        strokeBasis={strokeBasis}
        onStrokeBasisChange={setStrokeBasis}
        strokeColor={strokeColor}
        onStrokeColorChange={setStrokeColor}
        inheritToggle={<InheritToggleDemo />}
      />
    );
  }
};

export const Frame: Story = {
  render: function Render() {
    const [canvasWidth, setCanvasWidth] = useState(1080);
    const [canvasHeight, setCanvasHeight] = useState(1920);

    return (
      <FrameDesignPanel
        canvasWidth={canvasWidth}
        onCanvasWidthChange={setCanvasWidth}
        canvasHeight={canvasHeight}
        onCanvasHeightChange={setCanvasHeight}
      />
    );
  }
};

export const LayoutRandom: Story = {
  name: 'Layout (random scatter)',
  render: function Render() {
    const [layoutStyle, setLayoutStyle] = useState<LayoutStyle>('random');
    const [triangleCount, setTriangleCount] = useState(180);
    const [placementMode, setPlacementMode] = useState<PlacementMode>('scatter');
    const [bandCount, setBandCount] = useState(4);

    return (
      <LayoutDesignPanel
        layoutStyle={layoutStyle}
        onLayoutStyleChange={setLayoutStyle}
        layoutRows={4}
        onLayoutRowsChange={() => undefined}
        layoutColumns={6}
        onLayoutColumnsChange={() => undefined}
        triangleCount={triangleCount}
        onTriangleCountChange={setTriangleCount}
        placementMode={placementMode}
        onPlacementModeChange={setPlacementMode}
        bandCount={bandCount}
        onBandCountChange={setBandCount}
        inheritToggle={<InheritToggleDemo />}
      />
    );
  }
};

export const LayoutGrid: Story = {
  name: 'Layout (grid)',
  render: function Render() {
    const [layoutStyle, setLayoutStyle] = useState<LayoutStyle>('grid');
    const [layoutRows, setLayoutRows] = useState(8);
    const [layoutColumns, setLayoutColumns] = useState(12);
    const [placementMode, setPlacementMode] = useState<PlacementMode>('scatter');
    const [bandCount, setBandCount] = useState(4);

    return (
      <LayoutDesignPanel
        layoutStyle={layoutStyle}
        onLayoutStyleChange={setLayoutStyle}
        layoutRows={layoutRows}
        onLayoutRowsChange={setLayoutRows}
        layoutColumns={layoutColumns}
        onLayoutColumnsChange={setLayoutColumns}
        triangleCount={96}
        onTriangleCountChange={() => undefined}
        placementMode={placementMode}
        onPlacementModeChange={setPlacementMode}
        bandCount={bandCount}
        onBandCountChange={setBandCount}
        inheritToggle={<InheritToggleDemo />}
      />
    );
  }
};

export const BackgroundFlat: Story = {
  name: 'Background (flat sketch)',
  render: function Render() {
    const [backgroundTop, setBackgroundTop] = useState('#120f1c');
    const [backgroundBottom, setBackgroundBottom] = useState('#1a1628');
    const [accentColor, setAccentColor] = useState('#ff6b35');

    return (
      <BackgroundDesignPanel
        backgroundTop={backgroundTop}
        onBackgroundTopChange={setBackgroundTop}
        backgroundBottom={backgroundBottom}
        onBackgroundBottomChange={setBackgroundBottom}
        accentColor={accentColor}
        onAccentColorChange={setAccentColor}
        showLayeredControls={false}
        driftSpeed={0}
        onDriftSpeedChange={() => undefined}
        ambientLight={0}
        onAmbientLightChange={() => undefined}
        keyLightIntensity={0}
        onKeyLightIntensityChange={() => undefined}
        fillLightIntensity={0}
        onFillLightIntensityChange={() => undefined}
        fogNear={0}
        onFogNearChange={() => undefined}
        fogFar={0}
        onFogFarChange={() => undefined}
      />
    );
  }
};

export const BackgroundLayered: Story = {
  name: 'Background (layered sketch)',
  render: function Render() {
    const [backgroundTop, setBackgroundTop] = useState('#120f1c');
    const [backgroundBottom, setBackgroundBottom] = useState('#1a1628');
    const [accentColor, setAccentColor] = useState('#ff6b35');
    const [driftSpeed, setDriftSpeed] = useState(0.0002);
    const [ambientLight, setAmbientLight] = useState(0.4);
    const [keyLightIntensity, setKeyLightIntensity] = useState(1);
    const [fillLightIntensity, setFillLightIntensity] = useState(0.5);
    const [fogNear, setFogNear] = useState(10);
    const [fogFar, setFogFar] = useState(80);

    return (
      <BackgroundDesignPanel
        backgroundTop={backgroundTop}
        onBackgroundTopChange={setBackgroundTop}
        backgroundBottom={backgroundBottom}
        onBackgroundBottomChange={setBackgroundBottom}
        accentColor={accentColor}
        onAccentColorChange={setAccentColor}
        showLayeredControls
        driftSpeed={driftSpeed}
        onDriftSpeedChange={setDriftSpeed}
        ambientLight={ambientLight}
        onAmbientLightChange={setAmbientLight}
        keyLightIntensity={keyLightIntensity}
        onKeyLightIntensityChange={setKeyLightIntensity}
        fillLightIntensity={fillLightIntensity}
        onFillLightIntensityChange={setFillLightIntensity}
        fogNear={fogNear}
        onFogNearChange={setFogNear}
        fogFar={fogFar}
        onFogFarChange={setFogFar}
      />
    );
  }
};

export const SizePercent: Story = {
  name: 'Size (percent)',
  render: function Render() {
    const [sizeFormat, setSizeFormat] = useState<SizeFormat>('percent');
    const [sizeBasis, setSizeBasis] = useState<SizeBasis>('canvasWidth');
    const [sizeMin, setSizeMin] = useState(8);
    const [sizeMax, setSizeMax] = useState(14);
    const [spread, setSpread] = useState(1);

    return (
      <SizeDesignPanel
        sizeFormat={sizeFormat}
        onSizeFormatChange={setSizeFormat}
        sizeBasis={sizeBasis}
        onSizeBasisChange={setSizeBasis}
        sizeMin={sizeMin}
        onSizeMinChange={setSizeMin}
        sizeMax={sizeMax}
        onSizeMaxChange={setSizeMax}
        spread={spread}
        onSpreadChange={setSpread}
        inheritToggle={<InheritToggleDemo />}
      />
    );
  }
};

export const SizePixel: Story = {
  name: 'Size (pixels)',
  render: function Render() {
    const [sizeFormat, setSizeFormat] = useState<SizeFormat>('pixel');
    const [sizeBasis, setSizeBasis] = useState<SizeBasis>('canvasWidth');
    const [sizeMin, setSizeMin] = useState(24);
    const [sizeMax, setSizeMax] = useState(48);
    const [spread, setSpread] = useState(1);

    return (
      <SizeDesignPanel
        sizeFormat={sizeFormat}
        onSizeFormatChange={setSizeFormat}
        sizeBasis={sizeBasis}
        onSizeBasisChange={setSizeBasis}
        sizeMin={sizeMin}
        onSizeMinChange={setSizeMin}
        sizeMax={sizeMax}
        onSizeMaxChange={setSizeMax}
        spread={spread}
        onSpreadChange={setSpread}
        inheritToggle={<InheritToggleDemo />}
      />
    );
  }
};

export const LinePercent: Story = {
  name: 'Line (percent width)',
  render: function Render() {
    const [lineFormat, setLineFormat] = useState<LineFormat>('percent');
    const [lineBasis, setLineBasis] = useState<LineBasis>('canvasWidth');
    const [lineWidth, setLineWidth] = useState(0.5);

    return (
      <LineDesignPanel
        lineFormat={lineFormat}
        onLineFormatChange={setLineFormat}
        lineBasis={lineBasis}
        onLineBasisChange={setLineBasis}
        lineWidth={lineWidth}
        onLineWidthChange={setLineWidth}
        inheritToggle={<InheritToggleDemo />}
      />
    );
  }
};

export const LinePixel: Story = {
  name: 'Line (pixel width)',
  render: function Render() {
    const [lineFormat, setLineFormat] = useState<LineFormat>('pixel');
    const [lineBasis, setLineBasis] = useState<LineBasis>('canvasWidth');
    const [lineWidth, setLineWidth] = useState(2);

    return (
      <LineDesignPanel
        lineFormat={lineFormat}
        onLineFormatChange={setLineFormat}
        lineBasis={lineBasis}
        onLineBasisChange={setLineBasis}
        lineWidth={lineWidth}
        onLineWidthChange={setLineWidth}
        inheritToggle={<InheritToggleDemo />}
      />
    );
  }
};

export const RotateDefined: Story = {
  name: 'Rotate (defined angle)',
  render: function Render() {
    const [rotateBasis, setRotateBasis] = useState<RotateBasis>('defined');
    const [rotationValue, setRotationValue] = useState(45);
    const [rotationRange, setRotationRange] = useState(180);
    const [rotations, setRotations] = useState<RotationEntry[]>(['N', 30, 'E']);
    const [tiltRange, setTiltRange] = useState(0);
    const [depthMin, setDepthMin] = useState(-40);
    const [depthMax, setDepthMax] = useState(40);

    return (
      <RotateDesignPanel
        rotateBasis={rotateBasis}
        onRotateBasisChange={setRotateBasis}
        rotationValue={rotationValue}
        onRotationValueChange={setRotationValue}
        rotationRange={rotationRange}
        onRotationRangeChange={setRotationRange}
        rotations={rotations}
        onRotationsChange={setRotations}
        tiltRange={tiltRange}
        onTiltRangeChange={setTiltRange}
        depthMin={depthMin}
        onDepthMinChange={setDepthMin}
        depthMax={depthMax}
        onDepthMaxChange={setDepthMax}
        inheritToggle={<InheritToggleDemo />}
      />
    );
  }
};

export const RotateListLoop: Story = {
  name: 'Rotate (list loop)',
  render: function Render() {
    const [rotateBasis, setRotateBasis] = useState<RotateBasis>('visibleLoop');
    const [rotationValue, setRotationValue] = useState(0);
    const [rotationRange, setRotationRange] = useState(180);
    const [rotations, setRotations] = useState<RotationEntry[]>(['N', 30, 'E', 120]);
    const [tiltRange, setTiltRange] = useState(0);
    const [depthMin, setDepthMin] = useState(-40);
    const [depthMax, setDepthMax] = useState(40);

    return (
      <RotateDesignPanel
        rotateBasis={rotateBasis}
        onRotateBasisChange={setRotateBasis}
        rotationValue={rotationValue}
        onRotationValueChange={setRotationValue}
        rotationRange={rotationRange}
        onRotationRangeChange={setRotationRange}
        rotations={rotations}
        onRotationsChange={setRotations}
        tiltRange={tiltRange}
        onTiltRangeChange={setTiltRange}
        depthMin={depthMin}
        onDepthMinChange={setDepthMin}
        depthMax={depthMax}
        onDepthMaxChange={setDepthMax}
        inheritToggle={<InheritToggleDemo />}
      />
    );
  }
};

export const FullInspectorStack: Story = {
  name: 'Full inspector stack (registry order)',
  render: () => <DesignSidebarStackDemo />
};
