import type { ReactNode } from 'react';
import { PanelLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SidebarInset, SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import { RollSidebar, type RollsSection } from './roll-sidebar';
import type { RollView } from '@shared/rolls/feed';

function OpenNavigation() {
  const { toggleSidebar, isMobile, openMobile } = useSidebar();
  if (!isMobile) return null;
  return (
    <Button
      type="button"
      variant="outline"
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
  children
}: {
  section: RollsSection;
  view: RollView;
  staging: boolean;
  children: ReactNode;
}) {
  return (
    <SidebarProvider>
      <a
        href="#rolls-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-background focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <RollSidebar section={section} view={view} staging={staging} />
      <SidebarInset>
        <header className="flex items-center gap-2 border-b px-3 py-2 md:hidden">
          <OpenNavigation />
          <span className="font-semibold">Traingles</span>
          {staging ? <span className="text-muted-foreground text-xs">Staging</span> : null}
        </header>
        <main id="rolls-content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
