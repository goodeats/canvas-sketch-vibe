import type { ReactNode } from 'react';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { SidebarField } from './sidebar-field';

export interface SidebarSelectOption<T extends string = string> {
  value: T;
  label: string;
}

export interface SidebarSelectOptionGroup<T extends string = string> {
  label: string;
  options: SidebarSelectOption<T>[];
}

export interface SidebarSelectFieldProps<T extends string = string> {
  id: string;
  label: string;
  value: T;
  onValueChange: (value: T) => void;
  options: SidebarSelectOption<T>[] | SidebarSelectOptionGroup<T>[];
  placeholder?: string;
  compact?: boolean;
  className?: string;
  triggerClassName?: string;
}

function isGrouped<T extends string>(
  options: SidebarSelectOption<T>[] | SidebarSelectOptionGroup<T>[]
): options is SidebarSelectOptionGroup<T>[] {
  return options.length > 0 && 'options' in options[0];
}

export function SidebarSelectField<T extends string = string>({
  id,
  label,
  value,
  onValueChange,
  options,
  placeholder,
  compact = false,
  className,
  triggerClassName
}: SidebarSelectFieldProps<T>) {
  let selectContent: ReactNode;

  if (isGrouped(options)) {
    selectContent = options.map((group) => (
      <SelectGroup key={group.label}>
        <SelectLabel>{group.label}</SelectLabel>
        {group.options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectGroup>
    ));
  } else {
    selectContent = options.map((option) => (
      <SelectItem key={option.value} value={option.value}>
        {option.label}
      </SelectItem>
    ));
  }

  return (
    <SidebarField label={label} htmlFor={id} compact={compact} className={className}>
      <Select value={value} onValueChange={(next) => onValueChange(next as T)}>
        <SelectTrigger
          id={id}
          className={triggerClassName ?? (compact ? 'h-8 min-w-0 flex-1 text-xs' : 'w-full')}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>{selectContent}</SelectContent>
      </Select>
    </SidebarField>
  );
}
