import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { SidebarField } from './SidebarField';

export interface SidebarNumberFieldProps {
  id: string;
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  compact?: boolean;
  inputProps?: Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'id' | 'className'>;
}

export function SidebarNumberField({
  id,
  label,
  value,
  onValueChange,
  compact = false,
  inputProps
}: SidebarNumberFieldProps) {
  return (
    <SidebarField label={label} htmlFor={id} compact={compact}>
      <Input
        id={id}
        className={compact ? 'h-8 w-16' : undefined}
        value={value}
        onChange={(event) => onValueChange(Number(event.target.value))}
        {...inputProps}
      />
    </SidebarField>
  );
}
