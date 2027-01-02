import { useContext } from 'react';
import { HistoryControls } from '@/components/workspace/history-controls';
import { SketchHistoryContext } from '@/hooks/use-sketch-history';
import { SketchWorkspaceDetailsMenu } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-workspace-details-menu';
import { WorkspaceHeaderActionsMount } from '@/registry/radix-nova/blocks/sketch-workspace/components/workspace-header-actions-mount';

export function SketchWorkspaceHeaderActions({
  sketchDescription,
  sceneSummary,
  sketchType,
  selectedSketchId
}: {
  sketchDescription?: string;
  sceneSummary: string;
  sketchType: string;
  selectedSketchId?: string;
}) {
  const history = useContext(SketchHistoryContext);
  const filename = selectedSketchId ? `${selectedSketchId}.json` : 'Unsaved';

  return (
    <>
      {history ? (
        <HistoryControls
          canUndo={history.canUndo}
          canRedo={history.canRedo}
          onUndo={history.undo}
          onRedo={history.redo}
          variant="ghost"
          undoClassName="size-11"
          redoClassName="size-11"
        />
      ) : null}
      <WorkspaceHeaderActionsMount className="hidden md:flex" />
      <SketchWorkspaceDetailsMenu
        sketchDescription={sketchDescription}
        sceneSummary={sceneSummary}
        sketchType={sketchType}
        filename={filename}
      />
    </>
  );
}
