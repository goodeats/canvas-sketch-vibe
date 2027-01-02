import {
  type EditorActionRenderContext,
  resolveEditorPrimaryAction
} from '@features/editor/components/editor-action-registry';
import {
  formatSaveActionStatusLabel,
  SaveActionCluster,
  type SaveActionStatus
} from '@/components/workspace/save-action-cluster';

export type SketchSaveStatus = SaveActionStatus;

export function resolveSketchSaveStatus(ctx: EditorActionRenderContext, isDirty: boolean): SketchSaveStatus {
  if (ctx.isSaving || ctx.isCreating) {
    return 'saving';
  }

  if (!ctx.isPersisted || isDirty) {
    return 'unsaved';
  }

  return 'saved';
}

interface SketchSaveClusterProps {
  ctx: EditorActionRenderContext;
  isDirty: boolean;
}

export function SketchSaveCluster({ ctx, isDirty }: SketchSaveClusterProps) {
  const status = resolveSketchSaveStatus(ctx, isDirty);
  const primaryAction = resolveEditorPrimaryAction(ctx);
  const statusLabel =
    !ctx.isPersisted && !isDirty && status === 'unsaved' ? 'New sketch' : formatSaveActionStatusLabel(status);

  return (
    <SaveActionCluster
      status={status}
      statusLabel={statusLabel}
      primaryLabel={ctx.isPersisted ? 'Save' : 'Create'}
      onPrimary={() => primaryAction?.onClick()}
      primaryDisabled={primaryAction?.disabled}
      showPrimary={Boolean(primaryAction) && status !== 'saved'}
    />
  );
}
