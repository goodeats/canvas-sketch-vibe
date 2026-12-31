import { ModeToggle } from '@/components/mode-toggle';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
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
  const setHeaderActionsMount = useWorkspaceToolbarActionsMount();

  return (
    <header className="flex min-h-12 flex-wrap shrink-0 items-center gap-2 border-b border-border/50 bg-background/40 px-3 backdrop-blur sm:px-4">
      <SidebarTrigger aria-label="Open sketches" />
      <Separator orientation="vertical" className="hidden h-6 sm:block" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold" title={sketchName}>
          {sketchName}
        </p>
      </div>
      <div
        ref={setHeaderActionsMount ?? undefined}
        className="hidden items-center gap-2 empty:hidden md:flex"
      />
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
