import type { ReactNode } from 'react';
import { PlusIcon, XIcon } from 'lucide-react';
import {
  COMPASS_DIRECTION_LIST,
  formatRotationEntry,
  isArrayRotateBasis,
  rotateBases,
  type RotateBasis,
  type RotationEntry
} from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { SidebarNumberField } from '../fields/SidebarNumberField';
import type { SidebarSelectOptionGroup } from '../fields/SidebarSelectField';
import { BasisDesignPanel, BasisSelectInline } from './BasisDesignPanel';

const ROTATE_BASIS_GROUPS: SidebarSelectOptionGroup<RotateBasis>[] = [
  {
    label: 'Angle',
    options: [
      { value: 'defined', label: rotateBases.defined },
      { value: 'random', label: rotateBases.random }
    ]
  },
  {
    label: 'Compass',
    options: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map((value) => ({
      value: value as RotateBasis,
      label: rotateBases[value as RotateBasis]
    }))
  },
  {
    label: 'Rotation list',
    options: [
      { value: 'visibleRandom', label: rotateBases.visibleRandom },
      { value: 'visibleLoop', label: rotateBases.visibleLoop },
      { value: 'visibleLoopReverse', label: rotateBases.visibleLoopReverse }
    ]
  }
];

export interface RotationListFieldProps {
  rotations: RotationEntry[];
  onRotationsChange: (rotations: RotationEntry[]) => void;
  compact?: boolean;
}

export function RotationListField({ rotations, onRotationsChange, compact = false }: RotationListFieldProps) {
  return (
    <div className={cn('flex w-full flex-col gap-2', compact ? 'pt-0.5' : undefined)}>
      <div className="flex flex-wrap gap-1">
        {rotations.map((entry, index) => (
          <RotationEntryChip
            key={`${index}-${formatRotationEntry(entry)}`}
            entry={entry}
            onChange={(next) => {
              const nextRotations = [...rotations];
              nextRotations[index] = next;
              onRotationsChange(nextRotations);
            }}
            onRemove={() => onRotationsChange(rotations.filter((_, itemIndex) => itemIndex !== index))}
            removable={rotations.length > 1}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {COMPASS_DIRECTION_LIST.map((direction) => (
          <Button
            key={direction}
            type="button"
            variant="outline"
            size="sm"
            className="h-7 min-w-7 px-1.5 font-mono text-[11px]"
            aria-label={`Add ${direction} rotation`}
            onClick={() => onRotationsChange([...rotations, direction])}
          >
            {direction}
          </Button>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={() => onRotationsChange([...rotations, 0])}
        >
          <PlusIcon data-icon="inline-start" />
          Add °
        </Button>
      </div>
    </div>
  );
}

function RotationEntryChip({
  entry,
  onChange,
  onRemove,
  removable
}: {
  entry: RotationEntry;
  onChange: (entry: RotationEntry) => void;
  onRemove: () => void;
  removable: boolean;
}) {
  const isCompass = typeof entry === 'string';

  return (
    <div className="inline-flex h-7 items-center gap-0.5 rounded-md border border-border/70 bg-muted/40 pl-1.5 pr-0.5">
      {isCompass ? (
        <span className="font-mono text-[11px] font-medium">{entry}</span>
      ) : (
        <Input
          type="number"
          aria-label="Rotation degrees"
          className="h-6 w-12 border-0 bg-transparent px-1 text-[11px] shadow-none focus-visible:ring-0"
          step={1}
          value={entry}
          onChange={(event) => onChange(Number(event.target.value))}
        />
      )}
      {!isCompass ? <span className="pr-0.5 text-[10px] text-muted-foreground">°</span> : null}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="size-5"
        aria-label={`Remove ${formatRotationEntry(entry)} rotation`}
        disabled={!removable}
        onClick={onRemove}
      >
        <XIcon className="size-3" />
      </Button>
    </div>
  );
}

export interface RotateDesignPanelProps {
  rotateBasis: RotateBasis;
  onRotateBasisChange: (basis: RotateBasis) => void;
  rotationValue: number;
  onRotationValueChange: (value: number) => void;
  rotationRange: number;
  onRotationRangeChange: (value: number) => void;
  rotations: RotationEntry[];
  onRotationsChange: (rotations: RotationEntry[]) => void;
  tiltRange: number;
  onTiltRangeChange: (value: number) => void;
  depthMin: number;
  onDepthMinChange: (value: number) => void;
  depthMax: number;
  onDepthMaxChange: (value: number) => void;
  inheritToggle?: ReactNode;
}

export function RotateDesignPanel({
  rotateBasis,
  onRotateBasisChange,
  rotationValue,
  onRotationValueChange,
  rotationRange,
  onRotationRangeChange,
  rotations,
  onRotationsChange,
  tiltRange,
  onTiltRangeChange,
  depthMin,
  onDepthMinChange,
  depthMax,
  onDepthMaxChange,
  inheritToggle
}: RotateDesignPanelProps) {
  const showDefinedRotation = rotateBasis === 'defined';
  const showRandomRotationRange = rotateBasis === 'random';
  const showRotationsList = isArrayRotateBasis(rotateBasis);

  const inline = (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <BasisSelectInline
          title="Rotate"
          basis={rotateBasis}
          onBasisChange={onRotateBasisChange}
          basisOptions={ROTATE_BASIS_GROUPS}
        />
        {showDefinedRotation ? (
          <SidebarNumberField
            id="sidebar-rotate-value"
            label="°"
            value={rotationValue}
            onValueChange={onRotationValueChange}
            compact
            inputProps={{ type: 'number', step: 1 }}
          />
        ) : null}
        {showRandomRotationRange ? (
          <SidebarNumberField
            id="sidebar-rotate-range"
            label="Max°"
            value={rotationRange}
            onValueChange={onRotationRangeChange}
            compact
            inputProps={{ type: 'number', min: 0, step: 1 }}
          />
        ) : null}
      </div>
      {showRotationsList ? <RotationListField compact rotations={rotations} onRotationsChange={onRotationsChange} /> : null}
    </div>
  );

  return (
    <BasisDesignPanel
      title="Rotate"
      basis={rotateBasis}
      onBasisChange={onRotateBasisChange}
      basisOptions={ROTATE_BASIS_GROUPS}
      inheritToggle={inheritToggle}
      inline={inline}
      popoverContent={(
        <>
          <BasisSelectInline
            title="Rotate"
            basis={rotateBasis}
            onBasisChange={onRotateBasisChange}
            basisOptions={ROTATE_BASIS_GROUPS}
            basisLabel="Basis"
          />
          {showDefinedRotation ? (
            <SidebarNumberField
              id="sidebar-rotate-value-popover"
              label="Degrees"
              value={rotationValue}
              onValueChange={onRotationValueChange}
              inputProps={{ type: 'number', step: 1 }}
            />
          ) : null}
          {showRandomRotationRange ? (
            <SidebarNumberField
              id="sidebar-rotate-range-popover"
              label="Random range"
              value={rotationRange}
              onValueChange={onRotationRangeChange}
              inputProps={{ type: 'number', min: 0 }}
            />
          ) : null}
          {showRotationsList ? (
            <RotationListField rotations={rotations} onRotationsChange={onRotationsChange} />
          ) : null}
          <SidebarNumberField
            id="sidebar-rotate-tilt"
            label="3D tilt max (°)"
            value={tiltRange}
            onValueChange={onTiltRangeChange}
            inputProps={{ type: 'number', min: 0, step: 1 }}
          />
          <p className="text-xs text-muted-foreground">
            Random X/Y tilt in 3D space. Use 0 for flat, equilateral triangles.
          </p>
          <SidebarNumberField
            id="sidebar-rotate-depth-min"
            label="Depth min"
            value={depthMin}
            onValueChange={onDepthMinChange}
          />
          <SidebarNumberField
            id="sidebar-rotate-depth-max"
            label="Depth max"
            value={depthMax}
            onValueChange={onDepthMaxChange}
          />
        </>
      )}
    />
  );
}
