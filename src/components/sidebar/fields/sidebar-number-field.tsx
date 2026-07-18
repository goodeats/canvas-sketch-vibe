import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { SidebarField } from './sidebar-field';

const COMPACT_INPUT_CLASS =
  'h-8 min-w-[4.5rem] w-[5.5rem] max-w-full tabular-nums';

export interface SidebarNumberFieldProps {
  id: string;
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  compact?: boolean;
  className?: string;
  inputClassName?: string;
  inputProps?: Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'id' | 'className'>;
}

export function SidebarNumberField({
  id,
  label,
  value,
  onValueChange,
  compact = false,
  className,
  inputClassName,
  inputProps
}: SidebarNumberFieldProps) {
  return (
    <SidebarField label={label} htmlFor={id} compact={compact} className={className}>
      <Input
        id={id}
        className={cn(compact ? COMPACT_INPUT_CLASS : undefined, inputClassName)}
        value={value}
        onChange={(event) => onValueChange(Number(event.target.value))}
        {...inputProps}
      />
    </SidebarField>
  );
}
