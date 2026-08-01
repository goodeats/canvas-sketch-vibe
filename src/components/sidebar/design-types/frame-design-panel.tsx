import type { ReactNode } from 'react';
import { DesignRowNumberValue, DesignVariantFieldGroup } from '@/components/sidebar';
import { SidebarPanel } from '../shell/sidebar-panel';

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
      <DesignVariantFieldGroup
        className="w-full min-w-0"
        primary={(
          <DesignRowNumberValue
            id="sidebar-frame-width"
            value={canvasWidth}
            onValueChange={onCanvasWidthChange}
            prefix="W"
            className="min-w-0 flex-1"
            inputProps={{ min: 100, step: 1, 'aria-label': 'Width' }}
          />
        )}
        secondary={(
          <DesignRowNumberValue
            id="sidebar-frame-height"
            value={canvasHeight}
            onValueChange={onCanvasHeightChange}
            prefix="H"
            className="min-w-0 flex-1"
            inputProps={{ min: 100, step: 1, 'aria-label': 'Height' }}
          />
        )}
      />
    </SidebarPanel>
  );
}
