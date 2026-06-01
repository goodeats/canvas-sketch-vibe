import type { ReactNode } from 'react';
import { fillBases, type FillBasis } from '@shared/sketch';
import { SidebarColorField } from '../fields/SidebarColorField';
import { SidebarNumberField } from '../fields/SidebarNumberField';
import { BasisDesignPanel, BasisSelectInline } from './BasisDesignPanel';

const FILL_BASIS_OPTIONS = (Object.entries(fillBases) as [FillBasis, string][]).map(([value, label]) => ({
  value,
  label
}));

export interface FillDesignPanelProps {
  fillBasis: FillBasis;
  onFillBasisChange: (basis: FillBasis) => void;
  fillColor: string;
  onFillColorChange: (color: string) => void;
  opacityMin: number;
  onOpacityMinChange: (value: number) => void;
  opacityMax: number;
  onOpacityMaxChange: (value: number) => void;
  inheritToggle?: ReactNode;
}

export function FillDesignPanel({
  fillBasis,
  onFillBasisChange,
  fillColor,
  onFillColorChange,
  opacityMin,
  onOpacityMinChange,
  opacityMax,
  onOpacityMaxChange,
  inheritToggle
}: FillDesignPanelProps) {
  const showDefinedColor = fillBasis === 'defined';

  return (
    <BasisDesignPanel
      title="Fill"
      basis={fillBasis}
      onBasisChange={onFillBasisChange}
      basisOptions={FILL_BASIS_OPTIONS}
      inheritToggle={inheritToggle}
      inline={<BasisSelectInline title="Fill" basis={fillBasis} onBasisChange={onFillBasisChange} basisOptions={FILL_BASIS_OPTIONS} />}
      popoverContent={(
        <>
          {showDefinedColor ? (
            <SidebarColorField
              id="sidebar-fill-color"
              label="Defined color"
              value={fillColor}
              onValueChange={onFillColorChange}
            />
          ) : null}
          <SidebarNumberField
            id="sidebar-fill-opacity-min"
            label="Opacity min"
            value={opacityMin}
            onValueChange={onOpacityMinChange}
            inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
          />
          <SidebarNumberField
            id="sidebar-fill-opacity-max"
            label="Opacity max"
            value={opacityMax}
            onValueChange={onOpacityMaxChange}
            inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
          />
        </>
      )}
    />
  );
}
