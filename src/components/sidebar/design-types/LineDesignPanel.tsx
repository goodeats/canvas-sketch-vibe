import type { ReactNode } from 'react';
import type { LineBasis, LineFormat } from '@shared/sketch';
import { SidebarNumberField } from '../fields/SidebarNumberField';
import { SidebarPercentField } from '../fields/SidebarPercentField';
import { SidebarSelectField } from '../fields/SidebarSelectField';
import { SidebarPanel, SidebarPanelPopover } from '../shell/SidebarPanel';
import { LINE_BASIS_OPTIONS, LINE_FORMAT_OPTIONS } from './basisOptions';

export interface LineDesignPanelProps {
  lineFormat: LineFormat;
  onLineFormatChange: (format: LineFormat) => void;
  lineBasis: LineBasis;
  onLineBasisChange: (basis: LineBasis) => void;
  lineWidth: number;
  onLineWidthChange: (value: number) => void;
  inheritToggle?: ReactNode;
}

export function LineDesignPanel({
  lineFormat,
  onLineFormatChange,
  lineBasis,
  onLineBasisChange,
  lineWidth,
  onLineWidthChange,
  inheritToggle
}: LineDesignPanelProps) {
  const isPercent = lineFormat === 'percent';
  const unit = isPercent ? '%' : 'px';

  return (
    <SidebarPanel
      title="Line"
      bodyLayout="stack"
      inheritToggle={inheritToggle}
      popover={(
        <SidebarPanelPopover title="Line">
          <SidebarSelectField
            id="sidebar-line-format"
            label="Format"
            value={lineFormat}
            onValueChange={onLineFormatChange}
            options={LINE_FORMAT_OPTIONS}
            placeholder="Line format"
          />
          <SidebarSelectField
            id="sidebar-line-basis"
            label="Basis"
            value={lineBasis}
            onValueChange={onLineBasisChange}
            options={LINE_BASIS_OPTIONS}
            placeholder="Line basis"
          />
          <p className="text-xs text-muted-foreground">
            Set width to 0 to hide outlines. Width is a percent of the chosen basis length.
          </p>
        </SidebarPanelPopover>
      )}
    >
      {isPercent ? (
        <SidebarPercentField
          id="sidebar-line-width"
          label={`Width (${unit})`}
          value={lineWidth}
          onValueChange={onLineWidthChange}
          compact
          min={0}
          max={100}
          step={0.1}
        />
      ) : (
        <SidebarNumberField
          id="sidebar-line-width"
          label={`Width (${unit})`}
          value={lineWidth}
          onValueChange={onLineWidthChange}
          compact
          inputProps={{ type: 'number', min: 0, step: 1 }}
        />
      )}
    </SidebarPanel>
  );
}
