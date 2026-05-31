import {
  buildSketchDraft,
  getDefaultSketchParams,
  normalizeSketchLayers,
  resolveActiveLayerIndex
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

  return {
    name: sketch.name,
    description: sketch.description,
    type: sketch.type,
    editorMode: sketch.editorMode,
    script: sketch.script,
    params: normalized.params,
    layers: normalized.layers,
    activeLayerId: normalized.activeLayerId
  };
}

export function buildPreviewSketch(draft: SketchDraft, selectedSketch: SketchListItem | null): SketchDocument {
  const activeIndex = resolveActiveLayerIndex(draft);
  const activeParams = draft.layers[activeIndex]?.params ?? draft.params;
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
    params: {
      ...activeParams,
      canvasWidth: draft.params.canvasWidth,
      canvasHeight: draft.params.canvasHeight,
      backgroundTop: draft.params.backgroundTop,
      backgroundBottom: draft.params.backgroundBottom,
      accentColor: draft.params.accentColor,
      fillColor: draft.params.fillColor,
      ambientLight: draft.params.ambientLight,
      keyLightIntensity: draft.params.keyLightIntensity,
      fillLightIntensity: draft.params.fillLightIntensity,
      fogNear: draft.params.fogNear,
      fogFar: draft.params.fogFar,
      driftSpeed: draft.params.driftSpeed
    },
    layers: draft.layers,
    activeLayerId: draft.activeLayerId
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
  const activeIndex = resolveActiveLayerIndex(draft);
  const activeParams = draft.layers[activeIndex]?.params ?? draft.params;

  return {
    name: draft.name,
    description: draft.description,
    type: draft.type,
    editorMode: draft.editorMode,
    script: draft.script,
    params: {
      ...activeParams,
      canvasWidth: draft.params.canvasWidth,
      canvasHeight: draft.params.canvasHeight,
      backgroundTop: draft.params.backgroundTop,
      backgroundBottom: draft.params.backgroundBottom,
      accentColor: draft.params.accentColor,
      fillColor: draft.params.fillColor,
      ambientLight: draft.params.ambientLight,
      keyLightIntensity: draft.params.keyLightIntensity,
      fillLightIntensity: draft.params.fillLightIntensity,
      fogNear: draft.params.fogNear,
      fogFar: draft.params.fogFar,
      driftSpeed: draft.params.driftSpeed
    },
    layers: draft.layers,
    activeLayerId: draft.activeLayerId
  };
}
