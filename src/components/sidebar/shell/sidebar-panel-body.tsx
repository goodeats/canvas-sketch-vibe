import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type SidebarPanelBodyLayout = 'inline' | 'stack';

const BODY_LAYOUT_CLASS: Record<SidebarPanelBodyLayout, string> = {
  inline: 'flex flex-wrap items-center gap-1.5',
  stack: 'flex flex-col gap-2'
};

export interface SidebarPanelBodyProps {
  layout?: SidebarPanelBodyLayout;
  children: ReactNode;
  className?: string;
}

export function SidebarPanelBody({ layout = 'inline', children, className }: SidebarPanelBodyProps) {
  return (
    <div className={cn('px-2.5 pb-2.5', BODY_LAYOUT_CLASS[layout], className)}>
      {children}
    </div>
  );
}

export interface SidebarPanelRowProps {
  children: ReactNode;
  className?: string;
}

/** One logical control row — basis select plus suffix fields, or a pair of compact inputs. */
export function SidebarPanelRow({ children, className }: SidebarPanelRowProps) {
  return (
    <div className={cn('flex min-w-0 flex-wrap items-center gap-1.5', className)}>
      {children}
    </div>
  );
}
