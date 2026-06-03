import {
  buildDefaultScript,
  createSketchLayer,
  getDefaultSketchParams,
  normalizePalette
} from '@shared/sketch';
import type {
  PlacementMode,
  SketchDraft,
  SketchEditorMode,
  SketchParams,
  SketchType
} from '@shared/sketch';

type NumericParamKey = {
  [Key in keyof SketchParams]: SketchParams[Key] extends number ? Key : never;
}[keyof SketchParams];

type StringParamKey = {
  [Key in keyof SketchParams]: SketchParams[Key] extends string ? Key : never;
}[keyof SketchParams];

export function updateType(draft: SketchDraft, type: SketchType): SketchDraft {
  const params = getDefaultSketchParams(type);
  const layer = createSketchLayer('Layer 1', type);

  return {
    ...draft,
    type,
    script: buildDefaultScript(type),
    params,
    layers: [layer],
    activeLayerId: layer.id,
    export: draft.export
  };
}

export function updateEditorMode(draft: SketchDraft, editorMode: SketchEditorMode): SketchDraft {
  return {
    ...draft,
    editorMode,
    script: draft.script || buildDefaultScript(draft.type)
  };
}

export function updateNumberParam(
  draft: SketchDraft,
  key: NumericParamKey,
  value: string
): SketchDraft {
  return {
    ...draft,
    params: {
      ...draft.params,
      [key]: Number(value)
    }
  };
}

export function updateStringParam(
  draft: SketchDraft,
  key: StringParamKey,
  value: string
): SketchDraft {
  return {
    ...draft,
    params: {
      ...draft.params,
      [key]: value
    }
  };
}

export function updatePalette(draft: SketchDraft, value: string): SketchDraft {
  return {
    ...draft,
    params: {
      ...draft.params,
      palette: normalizePalette(
        value
          .split(',')
          .map((entry) => entry.trim())
          .filter(Boolean),
        draft.params.palette
      )
    }
  };
}

export function updatePlacementMode(draft: SketchDraft, placementMode: PlacementMode): SketchDraft {
  return {
    ...draft,
    params: {
      ...draft.params,
      placementMode
    }
  };
}
