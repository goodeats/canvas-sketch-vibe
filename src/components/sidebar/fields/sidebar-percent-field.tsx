import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';
import { SidebarField } from './sidebar-field';

const COMPACT_INPUT_CLASS = 'h-8 min-w-[4.5rem] w-[5.5rem] max-w-full tabular-nums';

export function clampPercent(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.min(max, Math.max(min, value));
}

export interface SidebarPercentValueProps {
  id: string;
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
}

export interface SidebarPercentFieldProps extends SidebarPercentValueProps {
  compact?: boolean;
  className?: string;
  inputClassName?: string;
}

/** Compact numeric input for percent (or percent-like) values — use with {@link SidebarPercentSlider} in a panel popover. */
export function SidebarPercentField({
  id,
  label,
  value,
  onValueChange,
  compact = false,
  className,
  inputClassName,
  min = 0,
  max = 100,
  step = 0.1
}: SidebarPercentFieldProps) {
  return (
    <SidebarField label={label} htmlFor={id} compact={compact} className={className}>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        className={cn(compact ? COMPACT_INPUT_CLASS : 'w-24 tabular-nums', inputClassName)}
        value={value}
        onChange={(event) => onValueChange(clampPercent(Number(event.target.value), min, max))}
      />
    </SidebarField>
  );
}

/** Full-width range control for panel gear popovers; pairs with {@link SidebarPercentField} on the panel body. */
export function SidebarPercentSlider({
  id,
  label,
  value,
  onValueChange,
  min = 0,
  max = 100,
  step = 0.1
}: SidebarPercentValueProps) {
  const sliderId = `${id}-slider`;
  const clampedValue = clampPercent(value, min, max);

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={sliderId} className="text-xs text-muted-foreground">
          {label}
        </Label>
        <span className="text-xs tabular-nums text-muted-foreground">{clampedValue}</span>
      </div>
      <Slider
        id={sliderId}
        aria-label={`${label} slider`}
        min={min}
        max={max}
        step={step}
        value={clampedValue}
        className="w-full cursor-pointer accent-primary"
        onChange={(event) => onValueChange(clampPercent(Number(event.target.value), min, max))}
      />
    </div>
  );
}
