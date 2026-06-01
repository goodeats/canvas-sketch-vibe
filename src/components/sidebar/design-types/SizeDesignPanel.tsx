import type { ReactNode } from 'react';
import type { SizeBasis, SizeFormat } from '@shared/sketch';
import { SidebarNumberField } from '../fields/SidebarNumberField';
import { SidebarPercentField } from '../fields/SidebarPercentField';
import { SidebarSelectField } from '../fields/SidebarSelectField';
import { SidebarPanel, SidebarPanelPopover } from '../shell/SidebarPanel';
import { SIZE_BASIS_OPTIONS, SIZE_FORMAT_OPTIONS } from './basisOptions';

export interface SizeDesignPanelProps {
  sizeFormat: SizeFormat;
  onSizeFormatChange: (format: SizeFormat) => void;
  sizeBasis: SizeBasis;
  onSizeBasisChange: (basis: SizeBasis) => void;
  sizeMin: number;
  onSizeMinChange: (value: number) => void;
  sizeMax: number;
  onSizeMaxChange: (value: number) => void;
  spread: number;
  onSpreadChange: (value: number) => void;
  inheritToggle?: ReactNode;
}

export function SizeDesignPanel({
  sizeFormat,
  onSizeFormatChange,
  sizeBasis,
  onSizeBasisChange,
  sizeMin,
  onSizeMinChange,
  sizeMax,
  onSizeMaxChange,
  spread,
  onSpreadChange,
  inheritToggle
}: SizeDesignPanelProps) {
  const isPercent = sizeFormat === 'percent';
  const unit = isPercent ? '%' : 'px';

  return (
    <SidebarPanel
      title="Size"
      bodyLayout="stack"
      inheritToggle={inheritToggle}
      popover={(
        <SidebarPanelPopover title="Size">
          <SidebarSelectField
            id="sidebar-size-format"
            label="Format"
            value={sizeFormat}
            onValueChange={onSizeFormatChange}
            options={SIZE_FORMAT_OPTIONS}
            placeholder="Size format"
          />
          <SidebarSelectField
            id="sidebar-size-basis"
            label="Basis"
            value={sizeBasis}
            onValueChange={onSizeBasisChange}
            options={SIZE_BASIS_OPTIONS}
            placeholder="Size basis"
          />
          <SidebarNumberField
            id="sidebar-size-spread"
            label="Spread"
            value={spread}
            onValueChange={onSpreadChange}
            inputProps={{ type: 'number', step: '0.01', min: 0.1 }}
          />
        </SidebarPanelPopover>
      )}
    >
      {isPercent ? (
        <>
          <SidebarPercentField
            id="sidebar-size-min"
            label={`Min (${unit})`}
            value={sizeMin}
            onValueChange={onSizeMinChange}
            compact
            min={0.01}
            max={100}
            step={0.1}
          />
          <SidebarPercentField
            id="sidebar-size-max"
            label={`Max (${unit})`}
            value={sizeMax}
            onValueChange={onSizeMaxChange}
            compact
            min={0.01}
            max={100}
            step={0.1}
          />
        </>
      ) : (
        <>
          <SidebarNumberField
            id="sidebar-size-min"
            label={`Min (${unit})`}
            value={sizeMin}
            onValueChange={onSizeMinChange}
            compact
            inputProps={{ type: 'number', min: 1, step: 1 }}
          />
          <SidebarNumberField
            id="sidebar-size-max"
            label={`Max (${unit})`}
            value={sizeMax}
            onValueChange={onSizeMaxChange}
            compact
            inputProps={{ type: 'number', min: 1, step: 1 }}
          />
        </>
      )}
    </SidebarPanel>
  );
}
