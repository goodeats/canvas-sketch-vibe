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
  sidebar?: ReactNode;
  preview: ReactNode;
  /** Omit for a page with nothing to edit. The preview then fills the width. */
  inspector?: ReactNode;
  /**
   * Host inside `EditorLayout`: preview + inspector only. The shared shell
   * owns nav, header, and the controls edge. Stories keep the default chrome.
   */
  embedded?: boolean;
}

type SketchWorkspaceShellProps = SketchWorkspaceShellBaseProps &
  (
    | ({ variant?: 'sketch' } & SketchWorkspaceToolbarProps)
    | ({ variant: 'prompt' } & PromptWorkspaceToolbarProps)
    | {
        variant: 'simple';
        headerTitle: string;
        headerSubtitle?: string;
        headerActions?: ReactNode;
        /** Give the actions their own row on phones, when they would squeeze the title. */
        stackHeaderActions?: boolean;
        /** Preview column width percent (35–75). Inspector takes the remainder. */
        previewColumnPercent?: number;
      }
  );

function WorkspaceBody({
  preview,
  inspector,
  collapsible,
  previewColumnPercent,
  className
}: {
  preview: ReactNode;
  inspector?: ReactNode;
  collapsible: boolean;
  previewColumnPercent?: number;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const inspectorId = useId();
  const hasInspector = inspector != null;

  return (
    <div
      className={cn(
        'grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden p-3 lg:p-4 xl:gap-4',
        hasInspector &&
          'lg:[grid-template-columns:var(--preview-split,minmax(0,1fr)_minmax(240px,280px))]',
        collapsible && 'grid-rows-[minmax(0,1fr)_auto] lg:grid-rows-1',
        className
      )}
      style={
        previewColumnPercent != null
          ? ({
              '--preview-split': `${previewColumnPercent}% minmax(0, 1fr)`
            } as CSSProperties)
          : undefined
      }
    >
      <section className="flex min-h-0 min-w-0 flex-col overflow-hidden">{preview}</section>
      {hasInspector ? (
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
      ) : null}
    </div>
  );
}

export function SketchWorkspaceShell(props: SketchWorkspaceShellProps) {
  const { sidebar, preview, inspector, embedded = false } = props;
  const hasInspector = inspector != null;
  const collapsible = hasInspector && props.variant !== 'prompt';
  const previewColumnPercent = props.variant === 'simple' ? props.previewColumnPercent : undefined;

  const body = (
    <WorkspaceBody
      preview={preview}
      inspector={inspector}
      collapsible={collapsible}
      previewColumnPercent={previewColumnPercent}
    />
  );

  if (embedded) {
    return <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">{body}</div>;
  }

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
            <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-3 border-b border-border/50 bg-background/80 px-4 backdrop-blur">
              <SidebarTrigger />
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-sm font-medium leading-normal" title={props.headerTitle}>
                  {props.headerTitle}
                </h1>
                {props.headerSubtitle ? (
                  <p className="truncate text-xs text-muted-foreground">{props.headerSubtitle}</p>
                ) : null}
              </div>
              {props.headerActions ? (
                <div
                  className={cn(
                    'flex items-center gap-2',
                    props.stackHeaderActions &&
                      'max-md:order-last max-md:basis-full max-md:flex-wrap max-md:pb-2'
                  )}
                >
                  {props.headerActions}
                </div>
              ) : null}
              <ModeToggle />
            </header>
          ) : (
            <SketchWorkspaceToolbar {...props} />
          )}
          {body}
        </SidebarInset>
      </SidebarProvider>
    </WorkspaceToolbarActionsProvider>
  );
}
