import type { CSSProperties, ReactNode } from 'react';
import { ModeToggle } from '@/components/mode-toggle';
import {
  Sidebar,
  SidebarContent,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger
} from '@/components/ui/sidebar';

const workspaceSidebarStyle = {
  '--sidebar-width': '17.5rem'
} as CSSProperties;

interface SketchWorkspaceShellProps {
  sidebar: ReactNode;
  preview: ReactNode;
  inspector: ReactNode;
  headerTitle?: string;
  headerSubtitle?: string;
}

export function SketchWorkspaceShell({
  sidebar,
  preview,
  inspector,
  headerTitle = 'Canvas Sketch Vibe',
  headerSubtitle = 'Sketch list, live preview, and inspector'
}: SketchWorkspaceShellProps) {
  return (
    <SidebarProvider
      className="h-svh max-h-svh overflow-hidden text-foreground"
      style={workspaceSidebarStyle}
    >
      <Sidebar
        collapsible="offcanvas"
        className="border-border/70 bg-sidebar/95 backdrop-blur"
      >
        <SidebarContent className="gap-0 overflow-hidden p-0">
          {sidebar}
        </SidebarContent>
      </Sidebar>
      <SidebarInset
        className="min-h-0 flex-1 overflow-hidden bg-background dark:bg-[radial-gradient(circle_at_top,_rgba(76,201,240,0.12),_transparent_28%),linear-gradient(180deg,_#0b1020_0%,_#111827_100%)] md:peer-data-[variant=inset]:m-0 md:peer-data-[variant=inset]:rounded-none md:peer-data-[variant=inset]:shadow-none"
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-border/50 bg-background/80 px-4 py-3 backdrop-blur">
          <SidebarTrigger />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium leading-none">{headerTitle}</p>
            <p className="truncate text-xs text-muted-foreground">{headerSubtitle}</p>
          </div>
          <ModeToggle />
        </header>
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden p-3 lg:grid-cols-[minmax(0,1fr)_minmax(240px,280px)] lg:p-4 xl:gap-4">
          <section className="flex min-h-0 min-w-0 flex-col overflow-hidden">{preview}</section>
          <section className="min-h-0 min-w-0 overflow-y-auto">{inspector}</section>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
