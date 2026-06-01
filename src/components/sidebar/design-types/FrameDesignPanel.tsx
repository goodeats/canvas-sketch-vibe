import type { ReactNode } from 'react';
import { SidebarNumberField } from '../fields/SidebarNumberField';
import { SidebarPanelRow } from '../shell/SidebarPanelBody';
import { SidebarPanel } from '../shell/SidebarPanel';

export interface FrameDesignPanelProps {
  canvasWidth: number;
  onCanvasWidthChange: (value: number) => void;
  canvasHeight: number;
  onCanvasHeightChange: (value: number) => void;
  exportPopover?: ReactNode;
}

export function FrameDesignPanel({
  canvasWidth,
  onCanvasWidthChange,
  canvasHeight,
  onCanvasHeightChange,
  exportPopover
}: FrameDesignPanelProps) {
  return (
    <SidebarPanel title="Frame" popover={exportPopover}>
      <SidebarPanelRow className="w-full gap-2">
        <SidebarNumberField
          id="sidebar-frame-width"
          label="W"
          value={canvasWidth}
          onValueChange={onCanvasWidthChange}
          compact
          className="min-w-0 flex-1"
          inputClassName="w-full"
          inputProps={{ type: 'number', min: 100, step: 1, 'aria-label': 'Width' }}
        />
        <SidebarNumberField
          id="sidebar-frame-height"
          label="H"
          value={canvasHeight}
          onValueChange={onCanvasHeightChange}
          compact
          className="min-w-0 flex-1"
          inputClassName="w-full"
          inputProps={{ type: 'number', min: 100, step: 1, 'aria-label': 'Height' }}
        />
      </SidebarPanelRow>
    </SidebarPanel>
  );
}
