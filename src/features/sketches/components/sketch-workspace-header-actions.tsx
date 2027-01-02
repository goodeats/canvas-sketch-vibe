import { Redo2, Undo2 } from 'lucide-react';
import { useContext } from 'react';
import { IconButton } from '@/components/ui/icon-button';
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
        <div className="flex">
          <IconButton
            type="button"
            variant="ghost"
            className="size-11"
            label="Undo"
            disabled={!history.canUndo}
            onClick={history.undo}
          >
            <Undo2 />
          </IconButton>
          <IconButton
            type="button"
            variant="ghost"
            className="size-11"
            label="Redo"
            disabled={!history.canRedo}
            onClick={history.redo}
          >
            <Redo2 />
          </IconButton>
        </div>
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
