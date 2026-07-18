import type { ReactNode } from 'react';
import type { SizeBasis, SizeFormat } from '@shared/sketch';
import { visibleSizeFields } from '@shared/sketch';
import { SidebarNumberField } from '../fields/sidebar-number-field';
import { SidebarPercentField, SidebarPercentSlider } from '../fields/sidebar-percent-field';
import { SidebarPanelRow } from '../shell/sidebar-panel-body';
import { FormatBasisDesignPanel } from './format-basis-design-panel';
import { SIZE_BASIS_OPTIONS, SIZE_FORMAT_OPTIONS } from './basis-options';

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
  const { isPercent, unit } = visibleSizeFields({ sizeFormat });

  return (
    <FormatBasisDesignPanel
      title="Size"
      format={sizeFormat}
      onFormatChange={onSizeFormatChange}
      formatOptions={SIZE_FORMAT_OPTIONS}
      basis={sizeBasis}
      onBasisChange={onSizeBasisChange}
      basisOptions={SIZE_BASIS_OPTIONS}
      inheritToggle={inheritToggle}
      popoverExtra={(
        <>
          {isPercent ? (
            <>
              <SidebarPercentSlider
                id="sidebar-size-min"
                label={`Min (${unit})`}
                value={sizeMin}
                onValueChange={onSizeMinChange}
                min={0.01}
                max={100}
                step={0.1}
              />
              <SidebarPercentSlider
                id="sidebar-size-max"
                label={`Max (${unit})`}
                value={sizeMax}
                onValueChange={onSizeMaxChange}
                min={0.01}
                max={100}
                step={0.1}
              />
            </>
          ) : null}
          <SidebarNumberField
            id="sidebar-size-spread"
            label="Spread"
            value={spread}
            onValueChange={onSpreadChange}
            inputProps={{ type: 'number', step: '0.01', min: 0.1 }}
          />
        </>
      )}
      inline={
        isPercent ? (
          <SidebarPanelRow className="w-full gap-2">
            <SidebarPercentField
              id="sidebar-size-min"
              label={`Min (${unit})`}
              value={sizeMin}
              onValueChange={onSizeMinChange}
              compact
              className="min-w-0 flex-1"
              inputClassName="w-full"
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
              className="min-w-0 flex-1"
              inputClassName="w-full"
              min={0.01}
              max={100}
              step={0.1}
            />
          </SidebarPanelRow>
        ) : (
          <SidebarPanelRow className="w-full gap-2">
            <SidebarNumberField
              id="sidebar-size-min"
              label={`Min (${unit})`}
              value={sizeMin}
              onValueChange={onSizeMinChange}
              compact
              className="min-w-0 flex-1"
              inputClassName="w-full"
              inputProps={{ type: 'number', min: 1, step: 1 }}
            />
            <SidebarNumberField
              id="sidebar-size-max"
              label={`Max (${unit})`}
              value={sizeMax}
              onValueChange={onSizeMaxChange}
              compact
              className="min-w-0 flex-1"
              inputClassName="w-full"
              inputProps={{ type: 'number', min: 1, step: 1 }}
            />
          </SidebarPanelRow>
        )
      }
    />
  );
}
