import type { ReactNode } from 'react';
import type { LineBasis, LineFormat } from '@shared/sketch';
import { visibleLineFields } from '@shared/sketch';
import { SidebarNumberField } from '../fields/sidebar-number-field';
import { SidebarPercentField, SidebarPercentSlider } from '../fields/sidebar-percent-field';
import { SidebarPanelRow } from '../shell/sidebar-panel-body';
import { FormatBasisDesignPanel } from './format-basis-design-panel';
import { LINE_BASIS_OPTIONS, LINE_FORMAT_OPTIONS } from './basis-options';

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
  const { isPercent, unit } = visibleLineFields({ lineFormat });

  return (
    <FormatBasisDesignPanel
      title="Line"
      format={lineFormat}
      onFormatChange={onLineFormatChange}
      formatOptions={LINE_FORMAT_OPTIONS}
      basis={lineBasis}
      onBasisChange={onLineBasisChange}
      basisOptions={LINE_BASIS_OPTIONS}
      inheritToggle={inheritToggle}
      popoverExtra={(
        <>
          {isPercent ? (
            <SidebarPercentSlider
              id="sidebar-line-width"
              label={`Width (${unit})`}
              value={lineWidth}
              onValueChange={onLineWidthChange}
              min={0}
              max={100}
              step={0.1}
            />
          ) : null}
          <p className="text-xs text-muted-foreground">
            Set width to 0 to hide outlines. Width is a percent of the chosen basis length.
          </p>
        </>
      )}
      inline={
        isPercent ? (
          <SidebarPanelRow className="w-full">
            <SidebarPercentField
              id="sidebar-line-width"
              label={`Width (${unit})`}
              value={lineWidth}
              onValueChange={onLineWidthChange}
              compact
              className="min-w-0 flex-1"
              inputClassName="w-full"
              min={0}
              max={100}
              step={0.1}
            />
          </SidebarPanelRow>
        ) : (
          <SidebarPanelRow className="w-full">
            <SidebarNumberField
              id="sidebar-line-width"
              label={`Width (${unit})`}
              value={lineWidth}
              onValueChange={onLineWidthChange}
              compact
              className="min-w-0 flex-1"
              inputClassName="w-full"
              inputProps={{ type: 'number', min: 0, step: 1 }}
            />
          </SidebarPanelRow>
        )
      }
    />
  );
}
