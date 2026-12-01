import { ROLLS_PATH } from '@shared/rolls/feed';
import { Images, LayoutDashboard, PenTool } from 'lucide-react';
import type { ReactNode } from 'react';
import { useRouteLoaderData } from 'react-router';
import { AppPanels, type AppPanelsLayout, type AppPanelTab } from '@/components/layout/app-panels';
import { RollSidebarBody, type RollsSection } from './roll-sidebar';
import { Wordmark } from './wordmark';

const STUDIO_SECTIONS = new Set<RollsSection>([
  'studio',
  'artworks',
  'collections',
  'offers',
  'publications',
  'campaigns'
]);

export function RollsShell({
  section,
  starred,
  staging,
  defaultOpen,
  defaultRightOpen = false,
  layout = 'auto',
  right,
  children,
  className
}: {
  section: RollsSection;
  starred: boolean;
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
  const onStudio = STUDIO_SECTIONS.has(section);
  const tabs: AppPanelTab[] = [
    {
      id: 'rolls',
      label: 'Rolls',
      href: ROLLS_PATH,
      icon: <Images aria-hidden="true" />,
      current: onFeed
    },
    {
      id: 'lab',
      label: 'Lab',
      href: '/lab',
      icon: <PenTool aria-hidden="true" />,
      current: section === 'lab'
    },
    {
      id: 'studio',
      label: 'Studio',
      href: '/dashboard',
      icon: <LayoutDashboard aria-hidden="true" />,
      current: onStudio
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
          recent={onFeed && !starred}
          starred={onFeed && starred}
          staging={staging}
        />
      }
      right={right ?? <p className="text-muted-foreground p-4 text-sm">Open a roll to see its details.</p>}
    >
      {children}
    </AppPanels>
  );
}
