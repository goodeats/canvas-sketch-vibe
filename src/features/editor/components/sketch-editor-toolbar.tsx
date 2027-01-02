import type { SketchListItem } from '@shared/sketch';
import { type RefObject, useMemo, useRef, useState } from 'react';
import { SketchDocumentMenu } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-document-menu';
import { SketchSaveCluster } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-save-cluster';
import {
  WorkspaceInspectorMobileActionsSlot,
  WorkspaceToolbarActionsSlot
} from '@/registry/radix-nova/blocks/sketch-workspace/components/workspace-toolbar-context';
import type { EditorActionHandlers } from './editor-action-registry';
import { SketchMetadataPopover } from './sketch-metadata-popover';

interface SketchEditorToolbarProps {
  handlers: EditorActionHandlers;
  isCreating: boolean;
  isDirty: boolean;
  isDuplicating: boolean;
  isPersisted: boolean;
  isRenaming: boolean;
  isSaving: boolean;
  isSavingAsTemplate: boolean;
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
  isSavingAsTemplate,
  isSubmitDisabled,
  selectedSketch
}: SketchEditorToolbarProps) {
  const [metadataOpen, setMetadataOpen] = useState(false);
  const metadataAnchorRef = useRef<HTMLElement | null>(null);
  const headerMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  function openMetadata(triggerRef: RefObject<HTMLButtonElement | null>) {
    metadataAnchorRef.current = triggerRef.current;
    setMetadataOpen(true);
  }

  const ctx = useMemo(
    () => ({
      handlers,
      isCreating,
      isDuplicating,
      isPersisted,
      isRenaming,
      isSaving,
      isSavingAsTemplate,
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
      isSavingAsTemplate,
      isSubmitDisabled,
      selectedSketch
    ]
  );

  const headerActions = (
    <>
      <SketchSaveCluster ctx={ctx} isDirty={isDirty} />
      <SketchDocumentMenu
        ctx={ctx}
        onOpenMetadata={() => openMetadata(headerMenuTriggerRef)}
        triggerRef={headerMenuTriggerRef}
      />
    </>
  );

  const mobileActions = (
    <>
      <SketchSaveCluster ctx={ctx} isDirty={isDirty} />
      <SketchDocumentMenu
        ctx={ctx}
        onOpenMetadata={() => openMetadata(mobileMenuTriggerRef)}
        triggerRef={mobileMenuTriggerRef}
      />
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
        anchorRef={metadataAnchorRef}
      />
    </>
  );
}
