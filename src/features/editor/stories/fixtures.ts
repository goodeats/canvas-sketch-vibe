import type { SketchListItem } from '@shared/sketch';
import { buildSketchDraft } from '@shared/sketch';
import type { EditorActionHandlers } from '../components/editor-action-registry';

export const noopHandlers: EditorActionHandlers = {
  onCreate: () => undefined,
  onRequestDelete: () => undefined,
  onRequestDuplicate: () => undefined,
  onRequestRename: () => undefined,
  onRequestSaveAsTemplate: () => undefined,
  onReset: () => undefined,
  onSave: () => undefined
};

const draft = buildSketchDraft(undefined, { sketchCount: 3 });

export const mockSelectedSketch: SketchListItem = {
  id: 'triangle-field-v2',
  name: draft.name,
  description: draft.description,
  type: draft.type,
  editorMode: draft.editorMode,
  script: draft.script,
  params: draft.params,
  layers: draft.layers,
  activeLayerId: draft.activeLayerId,
  export: draft.export,
  createdAt: '2025-05-31T12:00:00.000Z',
  updatedAt: '2025-05-31T12:00:00.000Z',
  category: 'example'
};

export const toolbarDefaults = {
  handlers: noopHandlers,
  isCreating: false,
  isDuplicating: false,
  isRenaming: false,
  isSaving: false,
  isSavingAsTemplate: false,
  isSubmitDisabled: false
} as const;
