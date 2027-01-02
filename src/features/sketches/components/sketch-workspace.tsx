import { SketchEditor } from '@features/editor/components/sketch-editor';
import { resolveSketchSceneSummary } from '@features/editor/components/sketch-scene-summary';
import { FocusCanvasView } from '@features/preview/components/focus-canvas-view';
import { SketchBoardView } from '@features/preview/components/sketch-board-view';
import { usePreviewMode } from '@features/preview/hooks/use-preview-mode';
import { SketchSidebar } from '@features/sketches/components/sketch-sidebar';
import { SketchWorkspaceHeaderActions } from '@features/sketches/components/sketch-workspace-header-actions';
import { useSketchActions } from '@features/sketches/hooks/use-sketch-actions';
import { useSketchDraft } from '@features/sketches/hooks/use-sketch-draft';
import type { SketchWorkspaceMode } from '@features/sketches/model/sketch-workspace-mode';
import { TemplateNameDialog } from '@features/templates/components/template-name-dialog';
import type { SketchListItem } from '@shared/sketch';
import { resolveNextSketchSequence } from '@shared/sketch';
import { type RefObject, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EditorLayout } from '@/components/layout/editor-layout';
import { WorkspaceControls } from '@/components/layout/workspace-controls';
import { Card, CardContent } from '@/components/ui/card';
import { PreviewLoading } from '@/components/ui/preview-loading';
import { PageTitle } from '@/components/ui/section-header';
import { SketchHistoryContext } from '@/hooks/use-sketch-history';
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';
import { ConfirmDeleteDialog } from '@/registry/radix-nova/blocks/sketch-workspace/components/confirm-delete-dialog';
import { DuplicateSketchDialog } from '@/registry/radix-nova/blocks/sketch-workspace/components/duplicate-sketch-dialog';
import { RenameSketchDialog } from '@/registry/radix-nova/blocks/sketch-workspace/components/rename-sketch-dialog';
import { SketchInspectorHeader } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-inspector-header';
import { SketchPreviewPanel } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-preview-panel';
import { SketchWorkspaceShell } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-workspace-shell';
import { WorkspaceToolbarActionsProvider } from '@/registry/radix-nova/blocks/sketch-workspace/components/workspace-toolbar-context';

export interface SketchWorkspaceProps {
  mode: SketchWorkspaceMode;
  sketches: SketchListItem[];
  staging: boolean;
  /** Required when `mode` is `edit`. */
  selectedSketch?: SketchListItem | null;
}

export function SketchWorkspace({ mode, sketches, staging, selectedSketch = null }: SketchWorkspaceProps) {
  if (mode === 'edit' && !selectedSketch)
    return (
      <EditorLayout section="sketches" staging={staging} title={<PageTitle>Sketch editor</PageTitle>}>
        <div className="relative flex-1">
          <PreviewLoading label="Loading sketch…" />
        </div>
      </EditorLayout>
    );
  return (
    <LoadedWorkspace
      key={selectedSketch?.id ?? mode}
      mode={mode}
      sketches={sketches}
      staging={staging}
      selectedSketch={selectedSketch}
    />
  );
}
function LoadedWorkspace({ mode, sketches, staging, selectedSketch = null }: SketchWorkspaceProps) {
  const navigate = useNavigate();
  const nextSketchCount = useMemo(() => resolveNextSketchSequence(sketches), [sketches]);

  const {
    actionData,
    isSaving,
    isCreating,
    isDuplicating,
    isRenaming,
    isSavingAsTemplate,
    handleCreate,
    handleSave,
    handleDelete,
    handleDuplicate,
    handleRename,
    handleSaveAsTemplate,
    actionError
  } = useSketchActions();

  const { draft, history, setDraft, previewSketch, resetDraft, markSubmitted, isDirty } = useSketchDraft({
    mode,
    actionData,
    selectedSketch,
    sketchCount: nextSketchCount
  });

  const { dialog, submitAction } = useUnsavedChangesGuard(isDirty);
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [isDuplicateOpen, setIsDuplicateOpen] = useState(false);
  const [isSaveAsTemplateOpen, setIsSaveAsTemplateOpen] = useState(false);
  const [saveAsTemplateOpener, setSaveAsTemplateOpener] = useState<RefObject<HTMLElement | null>>();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [previewMode, setPreviewMode] = usePreviewMode();

  const sceneSummary = useMemo(() => resolveSketchSceneSummary(previewSketch), [previewSketch]);

  const duplicateSourceName = selectedSketch?.name ?? draft.name ?? 'Untitled Sketch';
  const duplicateName = useMemo(() => `${duplicateSourceName} Copy`, [duplicateSourceName]);

  const handleCreateNew = () => {
    navigate('/new');
  };

  return (
    <SketchHistoryContext.Provider value={history}>
      <WorkspaceToolbarActionsProvider>
        {dialog}
        <EditorLayout
          section="sketches"
          staging={staging}
          title={<PageTitle>{previewSketch.name || 'Untitled Sketch'}</PageTitle>}
          actions={
            <SketchWorkspaceHeaderActions
              sketchDescription={previewSketch.description}
              sceneSummary={sceneSummary}
              sketchType={previewSketch.type}
              selectedSketchId={selectedSketch?.id}
            />
          }
          right={
            <WorkspaceControls>
              <SketchSidebar
                sketches={sketches}
                selectedSketchId={selectedSketch?.id}
                isLoading={false}
                onCreateNew={handleCreateNew}
              />
            </WorkspaceControls>
          }
        >
          <SketchWorkspaceShell
            embedded
            sketchName={previewSketch.name || 'Untitled Sketch'}
            sketchDescription={previewSketch.description}
            sceneSummary={sceneSummary}
            sketchType={previewSketch.type}
            selectedSketchId={selectedSketch?.id}
            preview={
              <SketchPreviewPanel
                sketchDescription={previewSketch.description}
                mode={previewMode}
                onModeChange={setPreviewMode}
                focusView={<FocusCanvasView sketch={previewSketch} />}
                boardView={
                  <SketchBoardView
                    sketches={sketches}
                    selectedSketchId={selectedSketch?.id}
                    onSelectSketch={(id) => navigate(`/sketches/${id}`)}
                    onOpenInFocus={(id) => {
                      navigate(`/sketches/${id}`);
                      setPreviewMode('focus');
                    }}
                  />
                }
              />
            }
            inspector={
              <div className="space-y-4">
                <SketchInspectorHeader
                  sceneSummary={sceneSummary}
                  filename={selectedSketch ? `${selectedSketch.id}.json` : 'Unsaved'}
                />
                {actionError ? (
                  <Card className="border-destructive/40 bg-destructive/10">
                    <CardContent className="pt-4 text-sm text-destructive">{actionError}</CardContent>
                  </Card>
                ) : null}
                <SketchEditor
                  draft={draft}
                  isDirty={isDirty}
                  previewSketch={previewSketch}
                  selectedSketch={selectedSketch}
                  isSaving={isSaving}
                  isCreating={isCreating}
                  isDuplicating={isDuplicating}
                  isRenaming={isRenaming}
                  isSavingAsTemplate={isSavingAsTemplate}
                  onDraftChange={setDraft}
                  onSave={(values) =>
                    submitAction(() => {
                      markSubmitted(values);
                      handleSave(values);
                    })
                  }
                  onCreate={(values) => submitAction(() => handleCreate(values))}
                  onRequestDelete={() => setIsDeleteOpen(true)}
                  onRequestDuplicate={() => setIsDuplicateOpen(true)}
                  onRequestRename={() => setIsRenameOpen(true)}
                  onRequestSaveAsTemplate={(opener) => {
                    setSaveAsTemplateOpener(opener);
                    setIsSaveAsTemplateOpen(true);
                  }}
                  onReset={resetDraft}
                />
              </div>
            }
          />
        </EditorLayout>

        {selectedSketch ? (
          <RenameSketchDialog
            open={isRenameOpen}
            defaultName={selectedSketch.name}
            isSubmitting={isRenaming}
            onOpenChange={setIsRenameOpen}
            onSubmit={(name) => {
              if (!name.trim() || name === selectedSketch.name) {
                setIsRenameOpen(false);
                return;
              }
              submitAction(() => handleRename(name.trim()));
              setIsRenameOpen(false);
            }}
          />
        ) : null}

        {selectedSketch ? (
          <DuplicateSketchDialog
            open={isDuplicateOpen}
            defaultName={duplicateName}
            isSubmitting={isDuplicating}
            onOpenChange={setIsDuplicateOpen}
            onSubmit={(name) => {
              if (!name.trim()) {
                return;
              }
              handleDuplicate(name.trim());
              setIsDuplicateOpen(false);
            }}
          />
        ) : null}

        {selectedSketch ? (
          <TemplateNameDialog
            open={isSaveAsTemplateOpen}
            title="Save as template"
            description="Saves this sketch's triangle shape. Colors and layout stay with the sketch."
            submitLabel="Save template"
            defaultName={selectedSketch.name}
            returnFocusRef={saveAsTemplateOpener}
            onOpenChange={setIsSaveAsTemplateOpen}
            onSubmit={handleSaveAsTemplate}
          />
        ) : null}

        {selectedSketch ? (
          <ConfirmDeleteDialog
            open={isDeleteOpen}
            sketchName={selectedSketch.name}
            sketchId={selectedSketch.id}
            onOpenChange={setIsDeleteOpen}
            onConfirm={() => {
              submitAction(handleDelete);
              setIsDeleteOpen(false);
            }}
          />
        ) : null}
      </WorkspaceToolbarActionsProvider>
    </SketchHistoryContext.Provider>
  );
}
