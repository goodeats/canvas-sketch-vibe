import type { ReactNode } from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export interface SidebarFieldProps {
  label: string;
  htmlFor?: string;
  compact?: boolean;
  className?: string;
  children: ReactNode;
}

export function SidebarField({
  label,
  htmlFor,
  compact = false,
  className,
  children
}: SidebarFieldProps) {
  return (
    <div
      className={cn(
        compact ? 'flex min-w-0 items-center gap-1.5' : 'grid gap-2',
        className
      )}
    >
      <Label
        htmlFor={htmlFor}
        className={compact ? 'shrink-0 text-xs text-muted-foreground' : undefined}
      >
        {label}
      </Label>
      {children}
    </div>
  );
}
