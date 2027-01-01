import { Redo2, Undo2 } from 'lucide-react';
import { useContext } from 'react';
import { ModeToggle } from '@/components/mode-toggle';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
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
      {history && (
        <div className="flex">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Undo"
            disabled={!history.canUndo}
            onClick={history.undo}
          >
            <Undo2 />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Redo"
            disabled={!history.canRedo}
            onClick={history.redo}
          >
            <Redo2 />
          </Button>
        </div>
      )}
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
