import type { ReactNode } from 'react';
import { SettingsIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger
} from '@/components/ui/popover';

interface InspectorPanelProps {
  title: string;
  children: ReactNode;
  popover?: ReactNode;
  inheritToggle?: ReactNode;
  headerActions?: ReactNode;
}

export function InspectorPanel({
  title,
  children,
  popover,
  inheritToggle,
  headerActions
}: InspectorPanelProps) {
  return (
    <div className="border-b border-border/50 last:border-b-0">
      <div className="flex h-8 items-center gap-1.5 px-2.5">
        <span className="min-w-0 flex-1 truncate text-xs font-medium">{title}</span>
        {inheritToggle}
        {headerActions}
        {popover}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 px-2.5 pb-2">{children}</div>
    </div>
  );
}

interface InspectorPanelPopoverProps {
  title: string;
  children: ReactNode;
  className?: string;
}

export function InspectorPanelPopover({ title, children, className }: InspectorPanelPopoverProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`${title} settings`} title={`${title} settings`}>
          <SettingsIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className={className ?? 'w-60'}>
        <PopoverHeader>
          <PopoverTitle>{title}</PopoverTitle>
        </PopoverHeader>
        <div className="space-y-3">{children}</div>
      </PopoverContent>
    </Popover>
  );
}

export function DesignPanelStack({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-card/95">
      {children}
    </div>
  );
}
