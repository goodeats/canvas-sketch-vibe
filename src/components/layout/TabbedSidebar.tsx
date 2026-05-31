import type { ReactNode } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

export interface TabbedSidebarTab {
  value: string;
  label: string;
  count?: number;
}

interface TabbedSidebarProps {
  tabs: TabbedSidebarTab[];
  defaultValue?: string;
  header?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function TabbedSidebar({
  tabs,
  defaultValue,
  header,
  className,
  children
}: TabbedSidebarProps) {
  const initialTab = defaultValue ?? tabs[0]?.value;

  return (
    <div className={cn('flex h-full min-h-0 flex-col gap-4', className)}>
      {header}
      <Tabs
        defaultValue={initialTab}
        className="flex min-h-0 flex-1 flex-col gap-3"
      >
        <TabsList className="w-full shrink-0">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="flex-1 px-2">
              <span className="truncate">{tab.label}</span>
              {tab.count !== undefined ? (
                <span className="text-muted-foreground tabular-nums">({tab.count})</span>
              ) : null}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">{children}</div>
      </Tabs>
    </div>
  );
}

interface TabbedSidebarPanelProps {
  value: string;
  className?: string;
  children: ReactNode;
}

export function TabbedSidebarPanel({ value, className, children }: TabbedSidebarPanelProps) {
  return (
    <TabsContent value={value} className={cn('mt-0 space-y-3 pr-2', className)}>
      {children}
    </TabsContent>
  );
}
