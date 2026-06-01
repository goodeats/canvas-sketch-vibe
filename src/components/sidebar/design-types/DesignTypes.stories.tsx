import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import type { FillBasis, LineBasis, LineFormat, RotateBasis, RotationEntry, SizeBasis, SizeFormat, StrokeBasis } from '@shared/sketch';
import { SidebarInheritToggle } from '../fields/SidebarInheritToggle';
import { FillDesignPanel } from '../design-types/FillDesignPanel';
import { LineDesignPanel } from '../design-types/LineDesignPanel';
import { PaletteDesignPanel } from '../design-types/PaletteDesignPanel';
import { RotateDesignPanel } from '../design-types/RotateDesignPanel';
import { SizeDesignPanel } from '../design-types/SizeDesignPanel';
import { StrokeDesignPanel } from '../design-types/StrokeDesignPanel';
import { SidebarPanelStack } from '../shell/SidebarPanelStack';
import { panelStackDecorator } from '../stories/decorators';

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
    const [palette, setPalette] = useState(['#ff6b35', '#004e89', '#f7f2ea', '#1a936f']);
    return <PaletteDesignPanel palette={palette} onPaletteChange={setPalette} inheritToggle={<InheritToggleDemo />} />;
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

export const AllBasisPanels: Story = {
  name: 'Fill + Stroke + Rotate stack',
  render: function Render() {
    const [fillBasis, setFillBasis] = useState<FillBasis>('paletteRandom');
    const [strokeBasis, setStrokeBasis] = useState<StrokeBasis>('defined');
    const [rotateBasis, setRotateBasis] = useState<RotateBasis>('visibleLoop');
    const [rotations, setRotations] = useState<RotationEntry[]>(['N', 45, 'E']);

    return (
      <SidebarPanelStack>
        <FillDesignPanel
          fillBasis={fillBasis}
          onFillBasisChange={setFillBasis}
          fillColor="#ff6b35"
          onFillColorChange={() => undefined}
          opacityMin={0.9}
          onOpacityMinChange={() => undefined}
          opacityMax={1}
          onOpacityMaxChange={() => undefined}
        />
        <StrokeDesignPanel
          strokeBasis={strokeBasis}
          onStrokeBasisChange={setStrokeBasis}
          strokeColor="#120f1c"
          onStrokeColorChange={() => undefined}
        />
        <RotateDesignPanel
          rotateBasis={rotateBasis}
          onRotateBasisChange={setRotateBasis}
          rotationValue={0}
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
        />
      </SidebarPanelStack>
    );
  }
};
