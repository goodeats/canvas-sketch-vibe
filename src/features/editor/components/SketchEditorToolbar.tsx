import { useMemo } from 'react';
import type { SketchListItem } from '@shared/sketch';
import { SketchEditorActions } from './SketchEditorActions';
import type { EditorActionHandlers } from './editorActionRegistry';
import { SketchEditorHeader } from './SketchEditorHeader';

interface SketchEditorToolbarProps {
  displayName: string;
  handlers: EditorActionHandlers;
  isCreating: boolean;
  isDuplicating: boolean;
  isPersisted: boolean;
  isRenaming: boolean;
  isSaving: boolean;
  isSubmitDisabled: boolean;
  selectedSketch: SketchListItem | null;
}

export function SketchEditorToolbar({
  displayName,
  handlers,
  isCreating,
  isDuplicating,
  isPersisted,
  isRenaming,
  isSaving,
  isSubmitDisabled,
  selectedSketch
}: SketchEditorToolbarProps) {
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

  return (
    <div className="space-y-3 rounded-xl border border-border/70 bg-card/95 p-3">
      <SketchEditorHeader displayName={displayName} selectedSketch={selectedSketch} />
      <SketchEditorActions ctx={ctx} />
    </div>
  );
}
