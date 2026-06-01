import type { ReactNode } from 'react';
import type { LineBasis, LineFormat } from '@shared/sketch';
import { visibleLineFields } from '@shared/sketch';
import { SidebarNumberField } from '../fields/SidebarNumberField';
import { SidebarPercentField } from '../fields/SidebarPercentField';
import { FormatBasisDesignPanel } from './FormatBasisDesignPanel';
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
        <p className="text-xs text-muted-foreground">
          Set width to 0 to hide outlines. Width is a percent of the chosen basis length.
        </p>
      )}
      inline={
        isPercent ? (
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
        )
      }
    />
  );
}
