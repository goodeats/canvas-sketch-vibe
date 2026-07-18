import type { FieldPath } from 'react-hook-form';
import type { LayerParamGroup, SketchDraft } from '@shared/sketch';
import { LAYER_PARAM_GROUPS } from '@shared/sketch';
import type { UseFormGetValues, UseFormSetValue } from 'react-hook-form';
import { ensureLayerGroupOverride } from './use-layer-group-params-prefix';

const LAYER_DESIGN_ROW_PATH_RE = /^layers\.(\d+)\.designRows\.(\w+)\.\d+\.params/;

export function parseLayerDesignRowEdit(
  fieldPath: string
): { layerIndex: number; group: LayerParamGroup } | null {
  const match = fieldPath.match(LAYER_DESIGN_ROW_PATH_RE);
  if (!match) {
    return null;
  }

  const group = match[2];
  if (!LAYER_PARAM_GROUPS.includes(group as LayerParamGroup)) {
    return null;
  }

  return { layerIndex: Number(match[1]), group: group as LayerParamGroup };
}

export function maybeEnsureLayerOverrideForDesignRowEdit(
  getValues: UseFormGetValues<SketchDraft>,
  setValue: UseFormSetValue<SketchDraft>,
  fieldPath: FieldPath<SketchDraft>
): void {
  const parsed = parseLayerDesignRowEdit(String(fieldPath));
  if (!parsed) {
    return;
  }

  ensureLayerGroupOverride(getValues, setValue, parsed.layerIndex, parsed.group);
}
