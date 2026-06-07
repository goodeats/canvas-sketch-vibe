import { useWorkspaceInspectorMobileActionsMount } from './workspace-toolbar-context';

interface SketchInspectorHeaderProps {
  sceneSummary: string;
  filename: string;
}

export function SketchInspectorHeader({ sceneSummary, filename }: SketchInspectorHeaderProps) {
  const setMobileActionsMount = useWorkspaceInspectorMobileActionsMount();

  return (
    <div className="space-y-3 border-b border-border/50 pb-3">
      <div className="space-y-0.5">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Inspector</p>
        <p className="truncate text-xs text-muted-foreground">{filename}</p>
        <p className="truncate text-xs text-muted-foreground" title={sceneSummary}>
          {sceneSummary}
        </p>
      </div>
      <div
        ref={setMobileActionsMount ?? undefined}
        className="flex flex-wrap items-center gap-2 empty:hidden md:hidden"
      />
    </div>
  );
}
