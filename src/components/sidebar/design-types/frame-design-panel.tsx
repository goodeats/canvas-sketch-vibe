import { ASPECT_PRESETS, aspectPresetFor } from '@shared/sketch';
import type { ReactNode } from 'react';
import { DesignRowNumberValue, DesignVariantFieldGroup } from '@/components/sidebar';
import { Button } from '@/components/ui/button';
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
  const active = aspectPresetFor(canvasWidth, canvasHeight);
  return (
    <SidebarPanel title="Frame" popover={exportPopover}>
      <fieldset className="m-0 flex w-full flex-wrap gap-1 border-0 p-0">
        <legend className="sr-only">Canvas aspect ratio</legend>
        {ASPECT_PRESETS.map((preset) => {
          const selected = active?.value === preset.value;
          return (
            <Button
              key={preset.value}
              type="button"
              variant={selected ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={selected}
              aria-label={`${preset.label} (${preset.width}×${preset.height})`}
              onClick={() => {
                onCanvasWidthChange(preset.width);
                onCanvasHeightChange(preset.height);
              }}
            >
              {preset.label}
            </Button>
          );
        })}
      </fieldset>
      <DesignVariantFieldGroup
        primary={
          <DesignRowNumberValue
            id="sidebar-frame-width"
            value={canvasWidth}
            onValueChange={onCanvasWidthChange}
            prefix="W"
            className="min-w-0 flex-1"
            inputProps={{ integer: true, max: 10000, min: 100, step: 1, 'aria-label': 'Width' }}
          />
        }
        secondary={
          <DesignRowNumberValue
            id="sidebar-frame-height"
            value={canvasHeight}
            onValueChange={onCanvasHeightChange}
            prefix="H"
            className="min-w-0 flex-1"
            inputProps={{ integer: true, max: 10000, min: 100, step: 1, 'aria-label': 'Height' }}
          />
        }
      />
    </SidebarPanel>
  );
}
