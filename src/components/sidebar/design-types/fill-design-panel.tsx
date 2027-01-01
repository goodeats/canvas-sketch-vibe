import type { FillBasis } from '@shared/sketch';
import { visibleFillFields } from '@shared/sketch';
import type { ReactNode } from 'react';
import { SidebarColorField } from '../fields/sidebar-color-field';
import { SidebarOpacityField } from '../fields/sidebar-opacity-field';
import { BasisDesignPanel, BasisSelectInline } from './basis-design-panel';
import { FILL_BASIS_OPTIONS } from './basis-options';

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
  const { definedColor } = visibleFillFields({ fillBasis });

  return (
    <BasisDesignPanel
      title="Fill"
      basis={fillBasis}
      onBasisChange={onFillBasisChange}
      basisOptions={FILL_BASIS_OPTIONS}
      inheritToggle={inheritToggle}
      inline={
        <BasisSelectInline
          title="Fill"
          basis={fillBasis}
          onBasisChange={onFillBasisChange}
          basisOptions={FILL_BASIS_OPTIONS}
        />
      }
      popoverContent={
        <>
          {definedColor ? (
            <SidebarColorField
              id="sidebar-fill-color"
              label="Defined color"
              value={fillColor}
              onValueChange={onFillColorChange}
            />
          ) : null}
          <SidebarOpacityField
            id="sidebar-fill-opacity-min"
            label="Opacity min"
            value={opacityMin}
            onValueChange={onOpacityMinChange}
          />
          <SidebarOpacityField
            id="sidebar-fill-opacity-max"
            label="Opacity max"
            value={opacityMax}
            onValueChange={onOpacityMaxChange}
          />
        </>
      }
    />
  );
}
