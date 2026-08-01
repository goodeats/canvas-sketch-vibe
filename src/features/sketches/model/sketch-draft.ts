import {
  buildSketchDraft,
  ensureMultiLayerDesignRows,
  getDefaultSketchParams,
  mergeExportSettings,
  normalizeSketchLayers,
  seedSketchDesignRows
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
  const params = {
    ...getDefaultSketchParams(sketch.type),
    ...sketch.params
  };
  const normalized = normalizeSketchLayers(
    sketch.type,
    params,
    sketch.layers,
    sketch.activeLayerId
  );
  const designRows = sketch.designRows ?? seedSketchDesignRows(sketch.type, normalized.params);
  const layers = ensureMultiLayerDesignRows(
    sketch.type,
    normalized.params,
    normalized.layers,
    designRows
  );

  return {
    name: sketch.name,
    description: sketch.description,
    type: sketch.type,
    editorMode: sketch.editorMode,
    script: sketch.script,
    params: normalized.params,
    designRows,
    layers,
    activeLayerId: normalized.activeLayerId,
    export: mergeExportSettings(sketch.export)
  };
}

export function buildPreviewSketch(draft: SketchDraft, selectedSketch: SketchListItem | null): SketchDocument {
  const base = selectedSketch
    ? (() => {
        const { category: _category, ...sketch } = selectedSketch;
        return sketch;
      })()
    : {
        id: 'preview',
        createdAt: new Date(0).toISOString(),
        updatedAt: new Date(0).toISOString()
      };

  return {
    ...base,
    ...draft,
    params: draft.params,
    designRows: draft.designRows,
    layers: draft.layers,
    activeLayerId: draft.activeLayerId,
    export: draft.export
  };
}

export function toCreateSketchInput(draft: SketchDraft): CreateSketchInput {
  return {
    name: draft.name,
    description: draft.description,
    type: draft.type,
    editorMode: draft.editorMode,
    script: draft.script,
    params: draft.params,
    export: draft.export
  };
}

export function toUpdateSketchInput(draft: SketchDraft): UpdateSketchInput {
  return {
    name: draft.name,
    description: draft.description,
    type: draft.type,
    editorMode: draft.editorMode,
    script: draft.script,
    params: draft.params,
    designRows: draft.designRows,
    layers: draft.layers,
    activeLayerId: draft.activeLayerId,
    export: draft.export
  };
}
