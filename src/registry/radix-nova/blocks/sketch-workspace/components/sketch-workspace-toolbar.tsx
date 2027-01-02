import { useContext } from 'react';
import { ModeToggle } from '@/components/mode-toggle';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { HistoryControls } from '@/components/workspace/history-controls';
import { SketchHistoryContext } from '@/hooks/use-sketch-history';
import { SketchWorkspaceDetailsMenu } from './sketch-workspace-details-menu';
import { useWorkspaceToolbarActionsMount } from './workspace-toolbar-context';

export interface SketchWorkspaceToolbarProps {
  sketchName: string;
  sketchDescription?: string;
  sceneSummary: string;
  sketchType: string;
  selectedSketchId?: string;
}

function formatFilename(selectedSketchId?: string): string {
  return selectedSketchId ? `${selectedSketchId}.json` : 'Unsaved';
}

export function SketchWorkspaceToolbar({
  sketchName,
  sketchDescription,
  sceneSummary,
  sketchType,
  selectedSketchId
}: SketchWorkspaceToolbarProps) {
  const history = useContext(SketchHistoryContext);
  const setHeaderActionsMount = useWorkspaceToolbarActionsMount();

  return (
    <header className="flex min-h-12 flex-wrap shrink-0 items-center gap-2 border-b border-border/50 bg-background/40 px-3 backdrop-blur sm:px-4">
      <SidebarTrigger aria-label="Open sketches" />
      <Separator orientation="vertical" className="hidden h-6 sm:block" />
      <div id="sketch-header-name" className="min-w-0 flex-1 has-[input]:[&>p]:hidden">
        <p className="truncate text-base font-semibold" title={sketchName}>
          {sketchName}
        </p>
      </div>
      <div
        ref={setHeaderActionsMount ?? undefined}
        className="hidden items-center gap-2 empty:hidden md:flex"
      />
      {history ? (
        <HistoryControls
          canUndo={history.canUndo}
          canRedo={history.canRedo}
          onUndo={history.undo}
          onRedo={history.redo}
          variant="ghost"
          undoClassName="size-9"
          redoClassName="size-9"
        />
      ) : null}
      <SketchWorkspaceDetailsMenu
        sketchDescription={sketchDescription}
        sceneSummary={sceneSummary}
        sketchType={sketchType}
        filename={formatFilename(selectedSketchId)}
      />
      <ModeToggle />
    </header>
  );
}
