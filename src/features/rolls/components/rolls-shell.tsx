import type { RollView } from '@shared/rolls/feed';
import { PanelLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { useRouteLoaderData } from 'react-router';
import { Button } from '@/components/ui/button';
import { SidebarInset, SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import { RollSidebar, type RollsSection } from './roll-sidebar';
import { Wordmark } from './wordmark';

function OpenNavigation() {
  const { toggleSidebar, isMobile, openMobile } = useSidebar();
  if (!isMobile) return null;
  return (
    <Button
      type="button"
      variant="ghost"
      className="size-11"
      aria-label="Open navigation"
      aria-expanded={openMobile}
      onClick={toggleSidebar}
    >
      <PanelLeft />
    </Button>
  );
}

export function RollsShell({
  section,
  view,
  staging,
  defaultOpen,
  children
}: {
  section: RollsSection;
  view: RollView;
  staging: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const root = useRouteLoaderData('root') as { sidebarOpen?: boolean } | undefined;
  const open = defaultOpen ?? root?.sidebarOpen ?? true;

  return (
    <SidebarProvider defaultOpen={open}>
      <a
        href="#rolls-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-background focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <RollSidebar section={section} view={view} staging={staging} />
      <SidebarInset className="min-h-svh md:min-h-[calc(100svh-1rem)]">
        <header className="flex h-12 items-center gap-2 border-b px-3 md:hidden">
          <OpenNavigation />
          <Wordmark className="text-foreground" />
          {staging ? <span className="text-muted-foreground text-xs">Staging</span> : null}
        </header>
        <div id="rolls-content" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
