import type { ReactNode } from 'react';
import { useWorkspaceInspectorMobileActionsMount } from './workspace-toolbar-context';

interface PromptInspectorHeaderProps {
  summary: string;
  filename?: string;
}

export function PromptInspectorHeader({ summary, filename }: PromptInspectorHeaderProps) {
  const setMobileActionsMount = useWorkspaceInspectorMobileActionsMount();

  return (
    <div className="space-y-3 border-b border-border/50 pb-3">
      <div className="space-y-0.5">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Generate</p>
        {filename ? <p className="truncate text-xs text-muted-foreground">{filename}</p> : null}
        <p className="truncate text-xs text-muted-foreground" title={summary}>
          {summary}
        </p>
      </div>
      <div
        ref={setMobileActionsMount ?? undefined}
        className="flex flex-wrap items-center gap-2 empty:hidden md:hidden"
      />
    </div>
  );
}

interface PromptPreviewPanelProps {
  description: string;
  children: ReactNode;
}

export function PromptPreviewPanel({ description, children }: PromptPreviewPanelProps) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-card/95">
      <div className="shrink-0 border-b border-border/50 px-3 py-2">
        <p className="truncate text-xs text-muted-foreground" title={description}>
          {description}
        </p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3">{children}</div>
    </div>
  );
}
