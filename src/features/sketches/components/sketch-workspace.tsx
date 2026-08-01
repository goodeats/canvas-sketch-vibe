import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { resolveNextSketchSequence } from '@shared/sketch';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { resolveSketchSceneSummary } from '@features/editor/components/sketch-scene-summary';
import { SketchEditor } from '@features/editor/components/sketch-editor';
import { FocusCanvasView } from '@features/preview/components/focus-canvas-view';
import { SketchBoardView } from '@features/preview/components/sketch-board-view';
import { usePreviewMode } from '@features/preview/hooks/use-preview-mode';
import { WorkspaceModeSelect } from '@/components/layout/workspace-mode-toggle';
import { SketchSidebar } from '@features/sketches/components/sketch-sidebar';
import { useSketchActions } from '@features/sketches/hooks/use-sketch-actions';
import { useSketchDraft } from '@features/sketches/hooks/use-sketch-draft';
import { useSketchList } from '@features/sketches/hooks/use-sketch-list';
import type { SketchWorkspaceMode } from '@features/sketches/model/sketch-workspace-mode';
import { ConfirmDeleteDialog } from '@/registry/radix-nova/blocks/sketch-workspace/components/confirm-delete-dialog';
import { DuplicateSketchDialog } from '@/registry/radix-nova/blocks/sketch-workspace/components/duplicate-sketch-dialog';
import { RenameSketchDialog } from '@/registry/radix-nova/blocks/sketch-workspace/components/rename-sketch-dialog';
import { SketchPreviewPanel } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-preview-panel';
import { SketchInspectorHeader } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-inspector-header';
import { SketchSidebarPanel } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-sidebar-panel';
import { SketchWorkspaceShell } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-workspace-shell';

export interface SketchWorkspaceProps {
  mode: SketchWorkspaceMode;
  /** Required when `mode` is `edit`. */
  sketchId?: string;
}

export function SketchWorkspace({ mode, sketchId }: SketchWorkspaceProps) {
  const navigate = useNavigate();

  const {
    sketches,
    selectedSketch,
    isLoading,
    error
  } = useSketchList(mode === 'edit' ? sketchId : undefined);

  useEffect(() => {
    if (mode === 'edit' && !isLoading && sketchId && sketches.length > 0 && !selectedSketch) {
      navigate('/', { replace: true });
    }
  }, [isLoading, mode, navigate, selectedSketch, sketchId, sketches.length]);

  const nextSketchCount = useMemo(
    () => resolveNextSketchSequence(sketches),
    [sketches]
  );

  const {
    draft,
    setDraft,
    previewSketch,
    resetDraft,
    startNewSketch
  } = useSketchDraft({
    mode,
    selectedSketch,
    sketchId: mode === 'edit' ? sketchId : undefined,
    isLoading,
    sketches,
    sketchCount: nextSketchCount,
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
    selectedSketch,
    navigate,
    setDraft
  });

  const [actionError, setActionError] = useState<string | null>(null);
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [isDuplicateOpen, setIsDuplicateOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [previewMode, setPreviewMode] = usePreviewMode();

  const sceneSummary = useMemo(
    () => resolveSketchSceneSummary(previewSketch),
    [previewSketch]
  );

  const duplicateSourceName = selectedSketch?.name ?? draft.name ?? 'Untitled Sketch';
  const duplicateName = useMemo(
    () => `${duplicateSourceName} Copy`,
    [duplicateSourceName]
  );

  const handleCreateNew = () => {
    startNewSketch();
    setActionError(null);
    navigate('/new');
  };

  const runAction = async (action: () => Promise<unknown>, successMessage: string) => {
    try {
      setActionError(null);
      await action();
      toast.success(successMessage);
    } catch (actionError) {
      const message = actionError instanceof Error ? actionError.message : 'Something went wrong.';
      setActionError(message);
      toast.error(message);
    }
  };

  return (
    <>
      <SketchWorkspaceShell
        sketchName={previewSketch.name || 'Untitled Sketch'}
        sketchDescription={previewSketch.description}
        sceneSummary={sceneSummary}
        sketchType={previewSketch.type}
        selectedSketchId={selectedSketch?.id}
        sidebar={(
          <SketchSidebarPanel>
            <div className="flex h-full min-h-0 flex-col gap-5">
              <WorkspaceModeSelect />
              <div className="min-h-0 flex-1 overflow-y-auto border-t border-border/50 pt-4">
                <SketchSidebar
                  sketches={sketches}
                  selectedSketchId={selectedSketch?.id}
                  isLoading={isLoading}
                  onCreateNew={handleCreateNew}
                />
              </div>
            </div>
          </SketchSidebarPanel>
        )}
        preview={(
          <SketchPreviewPanel
            sketchDescription={previewSketch.description}
            mode={previewMode}
            onModeChange={setPreviewMode}
            focusView={<FocusCanvasView sketch={previewSketch} />}
            boardView={(
              <SketchBoardView
                sketches={sketches}
                selectedSketchId={selectedSketch?.id}
                onSelectSketch={(id) => navigate(`/sketches/${id}`)}
                onOpenInFocus={(id) => {
                  navigate(`/sketches/${id}`);
                  setPreviewMode('focus');
                }}
              />
            )}
          />
        )}
        inspector={(
          <div className="space-y-4">
            <SketchInspectorHeader
              sceneSummary={sceneSummary}
              filename={selectedSketch ? `${selectedSketch.id}.json` : 'Unsaved'}
            />
            {error || actionError ? (
              <Card className="border-destructive/40 bg-destructive/10">
                <CardContent className="pt-4 text-sm text-destructive">{actionError ?? error}</CardContent>
              </Card>
            ) : null}
            <SketchEditor
              draft={draft}
              previewSketch={previewSketch}
              selectedSketch={selectedSketch}
              isSaving={isSaving}
              isCreating={isCreating}
              isDuplicating={isDuplicating}
              isRenaming={isRenaming}
              onDraftChange={setDraft}
              onSave={(nextDraft) => void runAction(() => handleSave(nextDraft), 'Sketch saved.')}
              onCreate={(nextDraft) => void runAction(() => handleCreate(nextDraft), 'Sketch created.')}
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
