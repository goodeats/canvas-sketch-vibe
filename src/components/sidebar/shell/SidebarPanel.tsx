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

export interface SidebarPanelProps {
  title: string;
  children: ReactNode;
  popover?: ReactNode;
  inheritToggle?: ReactNode;
  headerActions?: ReactNode;
}

export function SidebarPanel({
  title,
  children,
  popover,
  inheritToggle,
  headerActions
}: SidebarPanelProps) {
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

export interface SidebarPanelPopoverProps {
  title: string;
  children: ReactNode;
  className?: string;
}

export function SidebarPanelPopover({ title, children, className }: SidebarPanelPopoverProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`${title} settings`}
          title={`${title} settings`}
        >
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
