import { APP_BRAND } from '@shared/brand';
import { ROLLS_PATH } from '@shared/rolls/feed';
import { Images, LayoutDashboard, PenTool } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useRouteLoaderData } from 'react-router';
import type { AppPanelsLayout, AppPanelsRightEdge, AppPanelTab } from '@/components/layout/app-panels';
import { AppShell } from '@/components/layout/app-shell';
import { RollSidebarBody, type RollsSection } from './roll-sidebar';
import { TriangleMark, Wordmark } from './wordmark';

const STUDIO_SECTIONS = new Set<RollsSection>([
  'studio',
  'artworks',
  'collections',
  'offers',
  'publications',
  'campaigns'
]);

const EDITOR_SECTIONS = new Set<RollsSection>(['lab', 'sketches', 'prompts', 'templates']);

export function RollsShell({
  section,
  starred,
  staging,
  defaultOpen,
  defaultRightOpen = false,
  rightEdge = 'details',
  layout = 'auto',
  headerTitle,
  headerActions,
  right,
  children,
  className
}: {
  section: RollsSection;
  starred: boolean;
  staging: boolean;
  defaultOpen?: boolean;
  defaultRightOpen?: boolean;
  rightEdge?: AppPanelsRightEdge;
  layout?: AppPanelsLayout;
  headerTitle?: ReactNode;
  headerActions?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const root = useRouteLoaderData('root') as
    | { currentUser?: unknown; sidebarOpen?: boolean; panelRightOpen?: boolean | null }
    | undefined;
  const leftOpen = defaultOpen ?? root?.sidebarOpen ?? true;
  const rightOpen = root?.panelRightOpen ?? defaultRightOpen;
  const onFeed = section === 'feed' || section === 'detail';
  const onStudio = STUDIO_SECTIONS.has(section);
  const onEditor = EDITOR_SECTIONS.has(section);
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
    <AppShell
      layout={layout}
      className={className}
      defaultLeftOpen={leftOpen}
      defaultRightOpen={rightOpen}
      rightEdge={rightEdge}
      tabs={tabs}
      headerTitle={headerTitle}
      headerActions={headerActions}
      brand={
        <Link
          to="/"
          className="flex min-w-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {onEditor ? (
            <>
              <TriangleMark className="text-brand md:hidden" />
              <Wordmark className="hidden text-foreground md:inline" />
              <span className="sr-only md:hidden">{`${APP_BRAND} home`}</span>
              <span className="sr-only hidden md:inline"> home</span>
            </>
          ) : (
            <>
              <Wordmark className="text-foreground" />
              <span className="sr-only"> home</span>
            </>
          )}
          {staging ? <span className="text-muted-foreground text-xs">Staging</span> : null}
        </Link>
      }
      left={
        <RollSidebarBody
          owner={Boolean(root?.currentUser)}
          section={section}
          recent={onFeed && !starred}
          starred={onFeed && starred}
          staging={staging}
        />
      }
      right={right}
    >
      {children}
    </AppShell>
  );
}
