import type { ReactNode } from 'react';
import { strokeBases, type StrokeBasis } from '@shared/sketch';
import { SidebarColorField } from '../fields/SidebarColorField';
import { BasisDesignPanel, BasisSelectInline } from './BasisDesignPanel';

const STROKE_BASIS_OPTIONS = (Object.entries(strokeBases) as [StrokeBasis, string][]).map(([value, label]) => ({
  value,
  label
}));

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
  const showDefinedColor = strokeBasis === 'defined';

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
        showDefinedColor ? (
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
