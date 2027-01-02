import { TemplateDocumentPanel } from '@features/templates/components/template-document-panel';
import { TemplateJsonPanel } from '@features/templates/components/template-json-panel';
import { TemplatePreviewCanvas } from '@features/templates/components/template-preview-canvas';
import { TemplatePreviewPanel } from '@features/templates/components/template-workspace-chrome';
import { useTemplateActions } from '@features/templates/hooks/use-template-actions';
import { useTemplateDraft } from '@features/templates/hooks/use-template-draft';
import { createEmptyTemplateDraft } from '@features/templates/model/template-draft';
import type { TemplateWorkspaceMode } from '@features/templates/model/template-workspace-mode';
import {
  DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT,
  type TemplateDocument,
  type TemplateRecord
} from '@shared/templates';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { WorkspaceModeSelect } from '@/components/layout/workspace-mode-toggle';
import { Button } from '@/components/ui/button';
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';
import { SketchSidebarPanel } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-sidebar-panel';
import { SketchWorkspaceShell } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-workspace-shell';
import { ConfirmDeleteTemplateDialog } from './confirm-delete-template-dialog';
import { TemplateDetailsFields } from './template-details-fields';
import { TemplateGallery } from './template-gallery';
import { TemplateNameDialog } from './template-name-dialog';
import { TemplateSidebar } from './template-sidebar';
import { TemplateToolbar } from './template-toolbar';

const DEFAULT_PREVIEW_WIDTH_PERCENT = 60;

type OpenDialog = 'duplicate' | 'rename' | 'delete' | null;

export interface TemplateWorkspaceProps {
  mode: TemplateWorkspaceMode;
  templates: TemplateRecord[];
  /** Required when `mode` is `detail`. */
  selectedTemplate?: TemplateRecord | null;
  /** Starting shape when `mode` is `new`. */
  blankDocument?: TemplateDocument;
}

export function TemplateWorkspace(props: TemplateWorkspaceProps) {
  if (props.mode === 'list') {
    return (
      <SketchWorkspaceShell
        variant="simple"
        headerTitle="Templates"
        headerActions={
          <Button asChild>
            <Link to="/templates/new">New template</Link>
          </Button>
        }
        sidebar={<WorkspaceSidebar templates={props.templates} />}
        preview={<TemplateGallery templates={props.templates} />}
      />
    );
  }

  return <TemplateEditor key={props.selectedTemplate?.id ?? props.mode} {...props} />;
}

function WorkspaceSidebar({
  templates,
  selectedTemplateId
}: {
  templates: TemplateRecord[];
  selectedTemplateId?: string;
}) {
  return (
    <SketchSidebarPanel>
      <div className="flex h-full min-h-0 flex-col gap-5">
        <WorkspaceModeSelect />
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-border/50 pt-4">
          <TemplateSidebar templates={templates} selectedTemplateId={selectedTemplateId} />
        </div>
      </div>
    </SketchSidebarPanel>
  );
}

function TemplateEditor({
  templates,
  selectedTemplate = null,
  blankDocument = DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT
}: TemplateWorkspaceProps) {
  const { actionError, handleCreate, handleDelete, handleDuplicate, handleRename, handleSave, ...actions } =
    useTemplateActions();
  const { draft, updateDraft, isDirty, markSubmitted } = useTemplateDraft({
    selectedTemplate,
    createDraft: () => createEmptyTemplateDraft(blankDocument)
  });
  const { dialog: unsavedChangesDialog, submitAction } = useUnsavedChangesGuard(isDirty);
  const [previewWidthPercent, setPreviewWidthPercent] = useState(DEFAULT_PREVIEW_WIDTH_PERCENT);
  const [highlightedStepIndex, setHighlightedStepIndex] = useState<number | null>(null);
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const dialogTriggerRef = useRef<HTMLButtonElement>(null);

  const handleDialogOpenChange = (open: boolean) => {
    if (!open) {
      setOpenDialog(null);
    }
  };
  const handleDocumentChange = (document: TemplateDocument) => updateDraft({ document });
  const title = draft.name.trim() || 'Untitled template';

  return (
    <>
      {unsavedChangesDialog}
      <SketchWorkspaceShell
        variant="simple"
        headerTitle={title}
        previewColumnPercent={previewWidthPercent}
        stackHeaderActions={selectedTemplate !== null}
        headerActions={
          <TemplateToolbar
            kind={selectedTemplate?.category ?? 'new'}
            isDirty={isDirty}
            canSave={draft.name.trim().length > 0}
            isPending={actions.isPending}
            isCreating={actions.isCreating}
            isSaving={actions.isSaving}
            isStartingSketch={actions.isStartingSketch}
            dialogTriggerRef={dialogTriggerRef}
            onCreate={() => submitAction(() => handleCreate(draft))}
            onSave={() =>
              submitAction(() => {
                markSubmitted();
                handleSave(draft);
              })
            }
            onStartSketch={actions.handleStartSketch}
            onRequestDuplicate={() => setOpenDialog('duplicate')}
            onRequestRename={() => setOpenDialog('rename')}
            onRequestDelete={() => setOpenDialog('delete')}
          />
        }
        sidebar={<WorkspaceSidebar templates={templates} selectedTemplateId={selectedTemplate?.id} />}
        preview={
          <TemplatePreviewPanel
            previewWidthPercent={previewWidthPercent}
            onPreviewWidthPercentChange={setPreviewWidthPercent}
          >
            <TemplatePreviewCanvas
              document={draft.document}
              label={`${title} template preview`}
              highlightedStepIndex={highlightedStepIndex}
            />
          </TemplatePreviewPanel>
        }
        inspector={
          <div className="space-y-4 pb-3">
            {actionError ? (
              <p role="alert" className="px-1 text-sm text-destructive">
                {actionError}
              </p>
            ) : null}
            <TemplateDetailsFields
              draft={draft}
              isExample={selectedTemplate?.category === 'example'}
              onChange={updateDraft}
            />
            <TemplateDocumentPanel
              document={draft.document}
              onChange={handleDocumentChange}
              highlightedStepIndex={highlightedStepIndex}
              onHighlightedStepIndexChange={setHighlightedStepIndex}
            />
            <TemplateJsonPanel document={draft.document} onApply={handleDocumentChange} />
          </div>
        }
      />

      {selectedTemplate ? (
        <>
          <TemplateNameDialog
            open={openDialog === 'duplicate'}
            title="Duplicate template"
            description="The copy is saved under Mine."
            submitLabel="Duplicate"
            defaultName={`${selectedTemplate.name} Copy`}
            returnFocusRef={dialogTriggerRef}
            onOpenChange={handleDialogOpenChange}
            onSubmit={handleDuplicate}
          />
          <TemplateNameDialog
            open={openDialog === 'rename'}
            title="Rename template"
            description="This also changes the template's web address."
            submitLabel="Rename"
            defaultName={selectedTemplate.name}
            returnFocusRef={dialogTriggerRef}
            onOpenChange={handleDialogOpenChange}
            onSubmit={(name) => {
              if (name !== selectedTemplate.name) {
                handleRename(name);
              }
            }}
          />
          <ConfirmDeleteTemplateDialog
            open={openDialog === 'delete'}
            templateName={selectedTemplate.name}
            returnFocusRef={dialogTriggerRef}
            onOpenChange={handleDialogOpenChange}
            onConfirm={() => submitAction(handleDelete)}
          />
        </>
      ) : null}
    </>
  );
}
