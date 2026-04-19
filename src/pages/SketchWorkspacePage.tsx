import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { SketchEditor } from '@features/editor/components/SketchEditor';
import { SketchCanvas } from '@features/preview/components/SketchCanvas';
import { SketchSidebar } from '@features/sketches/components/SketchSidebar';
import { useSketchActions } from '@features/sketches/hooks/useSketchActions';
import { useSketchDraft } from '@features/sketches/hooks/useSketchDraft';
import { useSketchList } from '@features/sketches/hooks/useSketchList';
import { ConfirmDeleteDialog } from '@/registry/radix-nova/blocks/sketch-workspace/components/confirm-delete-dialog';
import { DuplicateSketchDialog } from '@/registry/radix-nova/blocks/sketch-workspace/components/duplicate-sketch-dialog';
import { RenameSketchDialog } from '@/registry/radix-nova/blocks/sketch-workspace/components/rename-sketch-dialog';
import { SketchPreviewPanel } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-preview-panel';
import { SketchSidebarPanel } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-sidebar-panel';
import { SketchWorkspaceShell } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-workspace-shell';

export function SketchWorkspacePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { sketchId } = useParams();

  const {
    sketches,
    selectedSketch,
    isLoading,
    error,
    setError,
    reloadSketches
  } = useSketchList(sketchId);

  const {
    draft,
    setDraft,
    previewSketch,
    resetDraft,
    startNewSketch
  } = useSketchDraft({
    selectedSketch,
    sketchId,
    pathname: location.pathname,
    isLoading,
    sketches,
    navigate
  });

  const {
    isSaving,
    isCreating,
    isDuplicating,
    isRenaming,
    handleCreate,
    handleSave,
    handleDelete,
    handleDuplicate,
    handleRename
  } = useSketchActions({
    draft,
    selectedSketch,
    navigate,
    setError,
    setDraft,
    reloadSketches: () => reloadSketches()
  });

  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [isDuplicateOpen, setIsDuplicateOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const duplicateSourceName = selectedSketch?.name ?? draft.name ?? 'Untitled Sketch';
  const duplicateName = useMemo(
    () => `${duplicateSourceName} Copy`,
    [duplicateSourceName]
  );

  const handleCreateNew = () => {
    startNewSketch();
    setError(null);
    navigate('/new');
  };

  const runAction = async (action: () => Promise<unknown>, successMessage: string) => {
    try {
      await action();
      toast.success(successMessage);
    } catch (actionError) {
      toast.error(actionError instanceof Error ? actionError.message : 'Something went wrong.');
    }
  };

  return (
    <>
      <SketchWorkspaceShell
        sidebar={(
          <SketchSidebarPanel>
            <SketchSidebar
              sketches={sketches}
              selectedSketchId={selectedSketch?.id}
              isLoading={isLoading}
              onCreateNew={handleCreateNew}
            />
          </SketchSidebarPanel>
        )}
        preview={(
          <SketchPreviewPanel
            sketch={previewSketch}
            selectedSketchId={selectedSketch?.id}
          >
            <SketchCanvas sketch={previewSketch} />
          </SketchPreviewPanel>
        )}
        inspector={(
          <div className="space-y-4">
            {error ? (
              <Card className="border-destructive/40 bg-destructive/10">
                <CardContent className="pt-4 text-sm text-destructive">{error}</CardContent>
              </Card>
            ) : null}
            <SketchEditor
              draft={draft}
              selectedSketch={selectedSketch}
              isSaving={isSaving}
              isCreating={isCreating}
              isDuplicating={isDuplicating}
              isRenaming={isRenaming}
              onDraftChange={setDraft}
              onSave={() => void runAction(handleSave, 'Sketch saved.')}
              onCreate={() => void runAction(handleCreate, 'Sketch created.')}
              onRequestDelete={() => setIsDeleteOpen(true)}
              onRequestDuplicate={() => setIsDuplicateOpen(true)}
              onRequestRename={() => setIsRenameOpen(true)}
              onReset={resetDraft}
            />
          </div>
        )}
      />

      {selectedSketch ? (
        <RenameSketchDialog
          open={isRenameOpen}
          defaultName={selectedSketch.name}
          isSubmitting={isRenaming}
          onOpenChange={setIsRenameOpen}
          onSubmit={async (name) => {
            if (!name.trim() || name === selectedSketch.name) {
              setIsRenameOpen(false);
              return;
            }

            await runAction(async () => {
              await handleRename(name.trim());
              setIsRenameOpen(false);
            }, 'Sketch renamed.');
          }}
        />
      ) : null}

      {selectedSketch ? (
        <DuplicateSketchDialog
          open={isDuplicateOpen}
          defaultName={duplicateName}
          isSubmitting={isDuplicating}
          onOpenChange={setIsDuplicateOpen}
          onSubmit={async (name) => {
            if (!name.trim()) {
              return;
            }

            await runAction(async () => {
              await handleDuplicate(name.trim());
              setIsDuplicateOpen(false);
            }, 'Sketch duplicated.');
          }}
        />
      ) : null}

      {selectedSketch ? (
        <ConfirmDeleteDialog
          open={isDeleteOpen}
          sketchName={selectedSketch.name}
          sketchId={selectedSketch.id}
          onOpenChange={setIsDeleteOpen}
          onConfirm={async () => {
            await runAction(async () => {
              await handleDelete();
              setIsDeleteOpen(false);
            }, 'Sketch deleted.');
          }}
        />
      ) : null}
    </>
  );
}
