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
import { cn } from '@/lib/utils';
import type { SidebarPanelBodyLayout } from './sidebar-panel-body';
import { SidebarPanelBody } from './sidebar-panel-body';

export interface SidebarPanelProps {
  title: string;
  children: ReactNode;
  bodyLayout?: SidebarPanelBodyLayout;
  popover?: ReactNode;
  inheritToggle?: ReactNode;
  headerActions?: ReactNode;
}

export function SidebarPanel({
  title,
  children,
  bodyLayout = 'inline',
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
      <SidebarPanelBody layout={bodyLayout}>{children}</SidebarPanelBody>
    </div>
  );
}

export interface SidebarPanelPopoverProps {
  title: string;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function SidebarPanelPopover({ title, children, className, bodyClassName }: SidebarPanelPopoverProps) {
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
        <div className={cn('space-y-3', bodyClassName)}>{children}</div>
      </PopoverContent>
    </Popover>
  );
}
