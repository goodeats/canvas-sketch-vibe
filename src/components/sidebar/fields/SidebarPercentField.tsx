import { Input } from '@/components/ui/input';
import { SidebarField } from './SidebarField';

function clampPercent(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.min(max, Math.max(min, value));
}

export interface SidebarPercentFieldProps {
  id: string;
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  compact?: boolean;
  min?: number;
  max?: number;
  step?: number;
}

export function SidebarPercentField({
  id,
  label,
  value,
  onValueChange,
  compact = false,
  min = 0,
  max = 100,
  step = 0.1
}: SidebarPercentFieldProps) {
  const clampedValue = clampPercent(value, min, max);

  return (
    <SidebarField label={label} htmlFor={id} compact={compact}>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        className={compact ? 'h-8 w-14 shrink-0' : 'w-24'}
        value={value}
        onChange={(event) => onValueChange(clampPercent(Number(event.target.value), min, max))}
      />
      <input
        aria-label={`${label} slider`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={clampedValue}
        className="h-1.5 min-w-0 flex-1 cursor-pointer accent-primary"
        onChange={(event) => onValueChange(clampPercent(Number(event.target.value), min, max))}
      />
    </SidebarField>
  );
}
