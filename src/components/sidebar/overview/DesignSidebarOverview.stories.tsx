import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import type { FillBasis, RotateBasis, RotationEntry, SizeFormat, StrokeBasis } from '@shared/sketch';
import { SidebarInheritToggle } from '../fields/SidebarInheritToggle';
import { SidebarNumberField } from '../fields/SidebarNumberField';
import { SidebarColorField } from '../fields/SidebarColorField';
import { FillDesignPanel } from '../design-types/FillDesignPanel';
import { LineDesignPanel } from '../design-types/LineDesignPanel';
import { PaletteDesignPanel } from '../design-types/PaletteDesignPanel';
import { RotateDesignPanel } from '../design-types/RotateDesignPanel';
import { SizeDesignPanel } from '../design-types/SizeDesignPanel';
import { StrokeDesignPanel } from '../design-types/StrokeDesignPanel';
import { SidebarPanel, SidebarPanelPopover } from '../shell/SidebarPanel';
import { SidebarPanelStack } from '../shell/SidebarPanelStack';
import { sidebarDecorator } from '../stories/decorators';

/**
 * Full inspector stack mock — the target composition for scaling design-type changes
 * across Fill, Stroke, Rotate, Palette, Size, Layout, Frame, and Background.
 */
const meta = {
  title: 'Sidebar/Overview/Design Sidebar',
  decorators: [sidebarDecorator],
  parameters: {
    layout: 'centered'
  }
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const FullStack: Story = {
  render: function Render() {
    const [palette, setPalette] = useState(['#ff6b35', '#004e89', '#f7f2ea']);
    const [fillBasis, setFillBasis] = useState<FillBasis>('paletteLoop');
    const [strokeBasis, setStrokeBasis] = useState<StrokeBasis>('defined');
    const [rotateBasis, setRotateBasis] = useState<RotateBasis>('visibleLoop');
    const [rotations, setRotations] = useState<RotationEntry[]>(['N', 30, 'E']);
    const [sizeFormat, setSizeFormat] = useState<SizeFormat>('percent');
    const [sizeMin, setSizeMin] = useState(8);
    const [sizeMax, setSizeMax] = useState(14);
    const [spread, setSpread] = useState(1);
    const [lineWidth, setLineWidth] = useState(0.5);
    const [triangleCount, setTriangleCount] = useState(180);
    const [canvasWidth, setCanvasWidth] = useState(1080);
    const [canvasHeight, setCanvasHeight] = useState(1920);
    const [bgTop, setBgTop] = useState('#120f1c');
    const [bgBottom, setBgBottom] = useState('#1a1628');
    const [inherited, setInherited] = useState(false);
    const inheritToggle = <SidebarInheritToggle inherited={inherited} onToggle={setInherited} />;

    return (
      <SidebarPanelStack>
        <SidebarPanel title="Frame">
          <SidebarNumberField
            id="overview-w"
            label="W"
            value={canvasWidth}
            onValueChange={setCanvasWidth}
            compact
            inputProps={{ type: 'number', min: 100 }}
          />
          <SidebarNumberField
            id="overview-h"
            label="H"
            value={canvasHeight}
            onValueChange={setCanvasHeight}
            compact
            inputProps={{ type: 'number', min: 100 }}
          />
        </SidebarPanel>

        <SidebarPanel
          title="Layout"
          inheritToggle={inheritToggle}
          popover={(
            <SidebarPanelPopover title="Layout">
              <p className="text-xs text-muted-foreground">Grid rows/columns and placement modes go here.</p>
            </SidebarPanelPopover>
          )}
        >
          <SidebarNumberField
            id="overview-count"
            label="Count"
            value={triangleCount}
            onValueChange={setTriangleCount}
            compact
            inputProps={{ type: 'number', min: 1 }}
          />
        </SidebarPanel>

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

        <SidebarPanel
          title="Background"
          popover={(
            <SidebarPanelPopover title="Background">
              <p className="text-xs text-muted-foreground">Lighting and fog controls for layered sketches.</p>
            </SidebarPanelPopover>
          )}
        >
          <SidebarColorField id="overview-bg-top" label="Top" value={bgTop} onValueChange={setBgTop} compact />
          <SidebarColorField id="overview-bg-bottom" label="Bottom" value={bgBottom} onValueChange={setBgBottom} compact />
        </SidebarPanel>
      </SidebarPanelStack>
    );
  }
};
