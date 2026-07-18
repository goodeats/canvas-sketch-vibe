import { ActionMenu } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import {
  resolveEditorMenuItems,
  resolveEditorPrimaryAction,
  type EditorActionRenderContext
} from './editor-action-registry';

interface SketchEditorActionsProps {
  ctx: EditorActionRenderContext;
}

export function SketchEditorActions({ ctx }: SketchEditorActionsProps) {
  const menuItems = resolveEditorMenuItems(ctx);
  const primaryAction = resolveEditorPrimaryAction(ctx);

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <ActionMenu items={menuItems} />
      {primaryAction ? (
        <Button
          type="button"
          size="sm"
          disabled={primaryAction.disabled}
          onClick={primaryAction.onClick}
        >
          {primaryAction.label}
        </Button>
      ) : null}
    </div>
  );
}
