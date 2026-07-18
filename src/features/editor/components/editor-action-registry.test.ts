import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { ActionMenuItem } from '@/components/ui/action-menu';
import {
  resolveEditorMenuItems,
  resolveEditorPrimaryAction,
  type EditorActionHandlers,
  type EditorActionRenderContext
} from './editor-action-registry.js';

const handlers: EditorActionHandlers = {
  onCreate: () => {},
  onRequestDelete: () => {},
  onRequestDuplicate: () => {},
  onRequestRename: () => {},
  onReset: () => {},
  onSave: () => {}
};

function buildContext(overrides: Partial<EditorActionRenderContext> = {}): EditorActionRenderContext {
  return {
    handlers,
    isCreating: false,
    isDuplicating: false,
    isPersisted: false,
    isRenaming: false,
    isSaving: false,
    isSubmitDisabled: false,
    selectedSketch: null,
    ...overrides
  };
}

describe('editorActionRegistry', () => {
  test('shows reset only for unsaved sketches', () => {
    const items = resolveEditorMenuItems(buildContext());

    assert.equal(items.length, 1);
    assert.equal(items[0]?.id, 'reset');
  });

  test('shows file lifecycle actions for persisted sketches', () => {
    const items = resolveEditorMenuItems(buildContext({ isPersisted: true }));

    assert.deepEqual(
      items.map((item: ActionMenuItem) => item.id),
      ['reset', 'rename', 'duplicate', 'delete']
    );
    assert.equal(items.at(-1)?.separatorBefore, true);
    assert.equal(items.at(-1)?.variant, 'destructive');
  });

  test('resolves create vs save primary actions', () => {
    const createAction = resolveEditorPrimaryAction(buildContext());
    const saveAction = resolveEditorPrimaryAction(buildContext({ isPersisted: true, isSaving: true }));

    assert.equal(createAction?.label, 'Create Sketch');
    assert.equal(saveAction?.label, 'Saving...');
  });
});
