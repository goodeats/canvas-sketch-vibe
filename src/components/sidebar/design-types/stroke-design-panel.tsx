import type { ReactNode } from 'react';
import type { StrokeBasis } from '@shared/sketch';
import { visibleStrokeFields } from '@shared/sketch';
import { SidebarColorField } from '../fields/sidebar-color-field';
import { BasisDesignPanel, BasisSelectInline } from './basis-design-panel';
import { STROKE_BASIS_OPTIONS } from './basis-options';

export interface StrokeDesignPanelProps {
  strokeBasis: StrokeBasis;
  onStrokeBasisChange: (basis: StrokeBasis) => void;
  strokeColor: string;
  onStrokeColorChange: (color: string) => void;
  inheritToggle?: ReactNode;
}

export function StrokeDesignPanel({
  strokeBasis,
  onStrokeBasisChange,
  strokeColor,
  onStrokeColorChange,
  inheritToggle
}: StrokeDesignPanelProps) {
  const { definedColor } = visibleStrokeFields({ strokeBasis });

  return (
    <BasisDesignPanel
      title="Stroke"
      basis={strokeBasis}
      onBasisChange={onStrokeBasisChange}
      basisOptions={STROKE_BASIS_OPTIONS}
      inheritToggle={inheritToggle}
      inline={(
        <BasisSelectInline
          title="Stroke"
          basis={strokeBasis}
          onBasisChange={onStrokeBasisChange}
          basisOptions={STROKE_BASIS_OPTIONS}
        />
      )}
      popoverContent={
        definedColor ? (
          <SidebarColorField
            id="sidebar-stroke-color"
            label="Defined color"
            value={strokeColor}
            onValueChange={onStrokeColorChange}
          />
        ) : undefined
      }
    />
  );
}
