import type { SketchListItem } from '@shared/sketch';
import type { RefObject } from 'react';
import type { ActionMenuItem } from '@/components/ui/action-menu';

export interface EditorActionHandlers {
  onCreate: () => void;
  onRequestDelete: () => void;
  onRequestDuplicate: () => void;
  onRequestRename: () => void;
  onRequestSaveAsTemplate: (opener?: RefObject<HTMLElement | null>) => void;
  onReset: () => void;
  onSave: () => void;
}

export interface EditorActionRenderContext {
  handlers: EditorActionHandlers;
  isCreating: boolean;
  isDuplicating: boolean;
  isPersisted: boolean;
  isRenaming: boolean;
  isSaving: boolean;
  isSavingAsTemplate: boolean;
  isSubmitDisabled: boolean;
  selectedSketch: SketchListItem | null;
  /** Button that opened the menu. Dialogs hand focus back to it. */
  menuTriggerRef?: RefObject<HTMLButtonElement | null>;
}

export interface EditorSecondaryActionDefinition {
  disabled?: (ctx: EditorActionRenderContext) => boolean;
  id: string;
  label: (ctx: EditorActionRenderContext) => string;
  order: number;
  run: (ctx: EditorActionRenderContext) => void;
  separatorBefore?: boolean;
  variant?: 'default' | 'destructive';
  visible?: (ctx: EditorActionRenderContext) => boolean;
}

export interface EditorPrimaryActionDefinition {
  disabled?: (ctx: EditorActionRenderContext) => boolean;
  id: string;
  label: (ctx: EditorActionRenderContext) => string;
  order: number;
  run: (ctx: EditorActionRenderContext) => void;
  visible?: (ctx: EditorActionRenderContext) => boolean;
}

export const EDITOR_SECONDARY_ACTION_REGISTRY: EditorSecondaryActionDefinition[] = [
  {
    id: 'reset',
    order: 0,
    label: () => 'Reset',
    run: (ctx) => ctx.handlers.onReset()
  },
  {
    id: 'rename',
    order: 10,
    visible: (ctx) => ctx.isPersisted,
    label: (ctx) => (ctx.isRenaming ? 'Renaming...' : 'Rename'),
    disabled: (ctx) => ctx.isRenaming,
    run: (ctx) => ctx.handlers.onRequestRename()
  },
  {
    id: 'duplicate',
    order: 20,
    visible: (ctx) => ctx.isPersisted,
    label: (ctx) => (ctx.isDuplicating ? 'Duplicating...' : 'Duplicate'),
    disabled: (ctx) => ctx.isDuplicating,
    run: (ctx) => ctx.handlers.onRequestDuplicate()
  },
  {
    id: 'save-as-template',
    order: 25,
    visible: (ctx) => ctx.isPersisted,
    label: (ctx) => (ctx.isSavingAsTemplate ? 'Saving template...' : 'Save as template'),
    disabled: (ctx) => ctx.isSavingAsTemplate,
    run: (ctx) => ctx.handlers.onRequestSaveAsTemplate(ctx.menuTriggerRef)
  },
  {
    id: 'delete',
    order: 30,
    visible: (ctx) => ctx.isPersisted,
    separatorBefore: true,
    variant: 'destructive',
    label: () => 'Delete',
    run: (ctx) => ctx.handlers.onRequestDelete()
  }
];

export const EDITOR_PRIMARY_ACTION_REGISTRY: EditorPrimaryActionDefinition[] = [
  {
    id: 'save',
    order: 0,
    visible: (ctx) => ctx.isPersisted,
    label: (ctx) => (ctx.isSaving ? 'Saving...' : 'Save Changes'),
    disabled: (ctx) => ctx.isSubmitDisabled,
    run: (ctx) => ctx.handlers.onSave()
  },
  {
    id: 'create',
    order: 1,
    visible: (ctx) => !ctx.isPersisted,
    label: (ctx) => (ctx.isCreating ? 'Creating...' : 'Create Sketch'),
    disabled: (ctx) => ctx.isSubmitDisabled,
    run: (ctx) => ctx.handlers.onCreate()
  }
];

function sortByOrder<T extends { order: number }>(left: T, right: T) {
  return left.order - right.order;
}

export function resolveEditorMenuItems(ctx: EditorActionRenderContext): ActionMenuItem[] {
  return EDITOR_SECONDARY_ACTION_REGISTRY.filter((definition) => definition.visible?.(ctx) ?? true)
    .sort(sortByOrder)
    .map((definition) => ({
      id: definition.id,
      label: definition.label(ctx),
      disabled: definition.disabled?.(ctx),
      separatorBefore: definition.separatorBefore,
      variant: definition.variant,
      onSelect: () => definition.run(ctx)
    }));
}

export function resolveEditorPrimaryAction(ctx: EditorActionRenderContext) {
  const definition = EDITOR_PRIMARY_ACTION_REGISTRY.filter((entry) => entry.visible?.(ctx) ?? true).sort(
    sortByOrder
  )[0];

  if (!definition) {
    return null;
  }

  return {
    disabled: definition.disabled?.(ctx) ?? false,
    label: definition.label(ctx),
    onClick: () => definition.run(ctx)
  };
}
