import { Input } from '@/components/ui/input';
import { SidebarField } from './sidebar-field';

export interface SidebarColorFieldProps {
  id: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  compact?: boolean;
}

export function SidebarColorField({
  id,
  label,
  value,
  onValueChange,
  compact = false
}: SidebarColorFieldProps) {
  return (
    <SidebarField label={label} htmlFor={id} compact={compact}>
      <Input
        id={id}
        type="color"
        className={compact ? 'h-8 w-10 shrink-0 px-1' : 'h-10'}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
      />
    </SidebarField>
  );
}
