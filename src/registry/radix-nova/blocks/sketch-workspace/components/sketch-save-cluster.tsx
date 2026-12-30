import {
  type EditorActionRenderContext,
  resolveEditorPrimaryAction
} from '@features/editor/components/editor-action-registry';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export type SketchSaveStatus = 'saved' | 'unsaved' | 'saving';

export function resolveSketchSaveStatus(ctx: EditorActionRenderContext, isDirty: boolean): SketchSaveStatus {
  if (ctx.isSaving || ctx.isCreating) {
    return 'saving';
  }

  if (!ctx.isPersisted || isDirty) {
    return 'unsaved';
  }

  return 'saved';
}

function formatSaveStatusLabel(status: SketchSaveStatus): string {
  switch (status) {
    case 'saved':
      return 'Saved';
    case 'saving':
      return 'Saving…';
    default:
      return 'Unsaved changes';
  }
}

interface SketchSaveClusterProps {
  ctx: EditorActionRenderContext;
  isDirty: boolean;
}

export function SketchSaveCluster({ ctx, isDirty }: SketchSaveClusterProps) {
  const status = resolveSketchSaveStatus(ctx, isDirty);
  const primaryAction = resolveEditorPrimaryAction(ctx);

  return (
    <div className="flex items-center gap-2">
      <Badge variant={status === 'saved' ? 'secondary' : 'outline'}>
        {!ctx.isPersisted && !isDirty && status === 'unsaved' ? 'New sketch' : formatSaveStatusLabel(status)}
      </Badge>
      {primaryAction && status !== 'saved' ? (
        <Button type="button" size="sm" disabled={primaryAction.disabled} onClick={primaryAction.onClick}>
          {status === 'saving' ? 'Saving…' : ctx.isPersisted ? 'Save' : 'Create'}
        </Button>
      ) : null}
    </div>
  );
}
