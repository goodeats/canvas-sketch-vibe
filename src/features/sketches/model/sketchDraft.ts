import {
  buildSketchDraft,
  getDefaultSketchParams
} from '@shared/sketch';
import type {
  CreateSketchInput,
  SketchDocument,
  SketchDraft,
  SketchListItem,
  UpdateSketchInput
} from '@shared/sketch';

export function createEmptyDraft(sketchCount = 1) {
  return buildSketchDraft('triangleField', { sketchCount });
}

export function buildDraftFromSketch(sketch: SketchDocument): SketchDraft {
  return {
    name: sketch.name,
    description: sketch.description,
    type: sketch.type,
    editorMode: sketch.editorMode,
    script: sketch.script,
    params: {
      ...getDefaultSketchParams(sketch.type),
      ...sketch.params
    }
  };
}

export function buildPreviewSketch(draft: SketchDraft, selectedSketch: SketchListItem | null): SketchDocument {
  if (selectedSketch) {
    const { category: _category, ...sketch } = selectedSketch;
    return {
      ...sketch,
      ...draft,
      params: draft.params
    };
  }

  return {
    id: 'preview',
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
    ...draft
  };
}

export function toCreateSketchInput(draft: SketchDraft): CreateSketchInput {
  return {
    name: draft.name,
    description: draft.description,
    type: draft.type,
    editorMode: draft.editorMode,
    script: draft.script,
    params: draft.params
  };
}

export function toUpdateSketchInput(draft: SketchDraft): UpdateSketchInput {
  return {
    name: draft.name,
    description: draft.description,
    type: draft.type,
    editorMode: draft.editorMode,
    script: draft.script,
    params: draft.params
  };
}
