import { useMemo, useState } from 'react';
import type { SketchListItem } from '@shared/sketch';
import { SketchDocumentMenu } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-document-menu';
import { SketchSaveCluster } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-save-cluster';
import {
  WorkspaceInspectorMobileActionsSlot,
  WorkspaceToolbarActionsSlot
} from '@/registry/radix-nova/blocks/sketch-workspace/components/workspace-toolbar-context';
import { SketchMetadataPopover } from './sketch-metadata-popover';
import type { EditorActionHandlers } from './editor-action-registry';

interface SketchEditorToolbarProps {
  handlers: EditorActionHandlers;
  isCreating: boolean;
  isDirty: boolean;
  isDuplicating: boolean;
  isPersisted: boolean;
  isRenaming: boolean;
  isSaving: boolean;
  isSubmitDisabled: boolean;
  selectedSketch: SketchListItem | null;
}

export function SketchEditorToolbar({
  handlers,
  isCreating,
  isDirty,
  isDuplicating,
  isPersisted,
  isRenaming,
  isSaving,
  isSubmitDisabled,
  selectedSketch
}: SketchEditorToolbarProps) {
  const [metadataOpen, setMetadataOpen] = useState(false);

  const ctx = useMemo(
    () => ({
      handlers,
      isCreating,
      isDuplicating,
      isPersisted,
      isRenaming,
      isSaving,
      isSubmitDisabled,
      selectedSketch
    }),
    [
      handlers,
      isCreating,
      isDuplicating,
      isPersisted,
      isRenaming,
      isSaving,
      isSubmitDisabled,
      selectedSketch
    ]
  );

  const headerActions = (
    <>
      <SketchSaveCluster ctx={ctx} isDirty={isDirty} />
      <SketchDocumentMenu ctx={ctx} onOpenMetadata={() => setMetadataOpen(true)} />
    </>
  );

  const mobileActions = (
    <>
      <SketchSaveCluster ctx={ctx} isDirty={isDirty} />
      <SketchDocumentMenu ctx={ctx} onOpenMetadata={() => setMetadataOpen(true)} />
    </>
  );

  return (
    <>
      <WorkspaceToolbarActionsSlot>{headerActions}</WorkspaceToolbarActionsSlot>
      <WorkspaceInspectorMobileActionsSlot>{mobileActions}</WorkspaceInspectorMobileActionsSlot>
      <SketchMetadataPopover
        open={metadataOpen}
        onOpenChange={setMetadataOpen}
        showTrigger={false}
      />
    </>
  );
}
