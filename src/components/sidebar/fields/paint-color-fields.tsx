import type { ReactNode } from 'react';
import { SidebarColorField } from './sidebar-color-field';

/** Shared vertical stack for Lab and sketch fill/stroke range color pairs. */
export function PaintRangeLayout({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 gap-2">{children}</div>;
}

export interface DefinedColorFieldProps {
  id: string;
  label?: string;
  value: string;
  onValueChange: (value: string) => void;
}

/** Shared defined-color control for fill/stroke popovers and Lab paint sections. */
export function DefinedColorField({
  id,
  label = 'Defined color',
  value,
  onValueChange
}: DefinedColorFieldProps) {
  return <SidebarColorField id={id} label={label} value={value} onValueChange={onValueChange} />;
}

export interface RangeColorFieldsProps {
  fromId: string;
  toId: string;
  fromLabel?: string;
  toLabel?: string;
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  /** Optional wrap (Lab stacks in a grid; sketch may leave bare). */
  wrap?: (fields: ReactNode) => ReactNode;
}

/** Shared from/to color pair for fill/stroke `range` basis. */
export function RangeColorFields({
  fromId,
  toId,
  fromLabel = 'From',
  toLabel = 'To',
  from,
  to,
  onFromChange,
  onToChange,
  wrap = (fields) => <div className="grid min-w-0 gap-2">{fields}</div>
}: RangeColorFieldsProps) {
  return wrap(
    <>
      <SidebarColorField id={fromId} label={fromLabel} value={from} onValueChange={onFromChange} />
      <SidebarColorField id={toId} label={toLabel} value={to} onValueChange={onToChange} />
    </>
  );
}
