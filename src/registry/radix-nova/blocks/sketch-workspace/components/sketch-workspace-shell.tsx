import { ChevronUp } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { useId, useState } from 'react';
import { ModeToggle } from '@/components/mode-toggle';
import { Button } from '@/components/ui/button';
import {
  Sidebar,
  SidebarContent,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger
} from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import type { PromptWorkspaceToolbarProps } from './prompt-workspace-toolbar';
import { PromptWorkspaceToolbar } from './prompt-workspace-toolbar';
import type { SketchWorkspaceToolbarProps } from './sketch-workspace-toolbar';
import { SketchWorkspaceToolbar } from './sketch-workspace-toolbar';
import { WorkspaceToolbarActionsProvider } from './workspace-toolbar-context';

const workspaceSidebarStyle = {
  '--sidebar-width': '17.5rem'
} as CSSProperties;

interface SketchWorkspaceShellBaseProps {
  sidebar: ReactNode;
  preview: ReactNode;
  inspector: ReactNode;
}

type SketchWorkspaceShellProps = SketchWorkspaceShellBaseProps &
  (
    | ({ variant?: 'sketch' } & SketchWorkspaceToolbarProps)
    | ({ variant: 'prompt' } & PromptWorkspaceToolbarProps)
    | {
        variant: 'simple';
        headerTitle: string;
        headerSubtitle?: string;
        /** Preview column width percent (35–75). Inspector takes the remainder. */
        previewColumnPercent?: number;
      }
  );

export function SketchWorkspaceShell(props: SketchWorkspaceShellProps) {
  const { sidebar, preview, inspector } = props;
  const [expanded, setExpanded] = useState(false);
  const inspectorId = useId();
  const collapsible = props.variant !== 'prompt';

  return (
    <WorkspaceToolbarActionsProvider>
      <SidebarProvider
        className="h-svh max-h-svh overflow-hidden text-foreground"
        style={workspaceSidebarStyle}
      >
        <Sidebar collapsible="offcanvas" className="border-border/70 bg-sidebar/95 backdrop-blur">
          <SidebarContent className="gap-0 overflow-hidden p-0">{sidebar}</SidebarContent>
        </Sidebar>
        <SidebarInset className="min-h-0 flex-1 overflow-hidden bg-background dark:bg-[radial-gradient(circle_at_top,_rgba(76,201,240,0.12),_transparent_28%),linear-gradient(180deg,_#0b1020_0%,_#111827_100%)] md:peer-data-[variant=inset]:m-0 md:peer-data-[variant=inset]:rounded-none md:peer-data-[variant=inset]:shadow-none">
          {props.variant === 'prompt' ? (
            <PromptWorkspaceToolbar {...props} />
          ) : props.variant === 'simple' ? (
            <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border/50 bg-background/80 px-4 backdrop-blur">
              <SidebarTrigger />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-none">{props.headerTitle}</p>
                {props.headerSubtitle ? (
                  <p className="truncate text-xs text-muted-foreground">{props.headerSubtitle}</p>
                ) : null}
              </div>
              <ModeToggle />
            </header>
          ) : (
            <SketchWorkspaceToolbar {...props} />
          )}
          <div
            className={cn(
              'grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden p-3 lg:[grid-template-columns:var(--preview-split,minmax(0,1fr)_minmax(240px,280px))] lg:p-4 xl:gap-4',
              collapsible && 'grid-rows-[minmax(0,1fr)_auto] lg:grid-rows-1'
            )}
            style={
              props.variant === 'simple' && props.previewColumnPercent != null
                ? ({
                    '--preview-split': `${props.previewColumnPercent}% minmax(0, 1fr)`
                  } as CSSProperties)
                : undefined
            }
          >
            <section className="flex min-h-0 min-w-0 flex-col overflow-hidden">{preview}</section>
            <section
              className={cn(
                'min-h-0 min-w-0',
                collapsible
                  ? 'flex flex-col rounded-xl border bg-background pb-[env(safe-area-inset-bottom)] lg:rounded-none lg:border-0 lg:bg-transparent lg:pb-0'
                  : 'overflow-y-auto',
                collapsible && expanded && 'h-[40dvh] lg:h-auto'
              )}
            >
              {collapsible && (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 shrink-0 lg:hidden"
                  aria-controls={inspectorId}
                  aria-expanded={expanded}
                  onClick={() => setExpanded(!expanded)}
                >
                  <ChevronUp className={expanded ? 'rotate-180' : undefined} />
                  {expanded ? 'Collapse inspector' : 'Open inspector'}
                </Button>
              )}
              <div
                id={inspectorId}
                className={cn(
                  collapsible && 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 lg:px-0',
                  collapsible && !expanded && 'hidden lg:block'
                )}
              >
                {inspector}
              </div>
            </section>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </WorkspaceToolbarActionsProvider>
  );
}
