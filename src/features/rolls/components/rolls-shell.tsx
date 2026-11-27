import type { RollView } from '@shared/rolls/feed';
import { Images, PenTool, Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { useRouteLoaderData } from 'react-router';
import { AppPanels, type AppPanelsLayout, type AppPanelTab } from '@/components/layout/app-panels';
import { RollSidebarBody, type RollsSection } from './roll-sidebar';
import { Wordmark } from './wordmark';

export function RollsShell({
  section,
  view,
  staging,
  defaultOpen,
  defaultRightOpen = false,
  layout = 'auto',
  right,
  children,
  className
}: {
  section: RollsSection;
  view: RollView;
  staging: boolean;
  defaultOpen?: boolean;
  defaultRightOpen?: boolean;
  layout?: AppPanelsLayout;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const root = useRouteLoaderData('root') as
    | { sidebarOpen?: boolean; panelRightOpen?: boolean | null }
    | undefined;
  const leftOpen = defaultOpen ?? root?.sidebarOpen ?? true;
  const rightOpen = root?.panelRightOpen ?? defaultRightOpen;
  const onFeed = section === 'feed' || section === 'detail';
  const tabs: AppPanelTab[] = [
    {
      id: 'rolls',
      label: 'Rolls',
      href: '/rolls',
      icon: <Images aria-hidden="true" />,
      current: onFeed && view !== 'starred'
    },
    {
      id: 'starred',
      label: 'Starred',
      href: '/rolls?view=starred',
      icon: <Star aria-hidden="true" />,
      current: onFeed && view === 'starred'
    },
    {
      id: 'lab',
      label: 'Lab',
      href: '/lab',
      icon: <PenTool aria-hidden="true" />,
      current: section === 'lab'
    }
  ];

  return (
    <AppPanels
      layout={layout}
      className={className}
      defaultLeftOpen={leftOpen}
      defaultRightOpen={rightOpen}
      tabs={tabs}
      brand={
        <>
          <Wordmark className="text-foreground" />
          {staging ? <span className="text-muted-foreground text-xs">Staging</span> : null}
        </>
      }
      left={
        <RollSidebarBody
          section={section}
          recent={section !== 'lab' && view !== 'starred'}
          starred={section !== 'lab' && view === 'starred'}
          staging={staging}
        />
      }
      right={right ?? <p className="text-muted-foreground p-4 text-sm">Open a roll to see its details.</p>}
    >
      {children}
    </AppPanels>
  );
}
