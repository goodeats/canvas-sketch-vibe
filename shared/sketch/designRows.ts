import { LAYER_PARAM_GROUPS, pickLayerParamGroup } from './layerOverrides.js';
import { mergeSketchParams } from './utils.js';
import type {
  LayerParamGroup,
  SketchDesignRow,
  SketchDesignRowsByGroup,
  SketchParams,
  SketchType
} from './types.js';

export function createDesignRowId(): string {
  return `design-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createSeedDesignRowId(group: LayerParamGroup, index: number): string {
  return `seed-${group}-${index}`;
}

export function createDesignRow(params: Partial<SketchParams>, visible = true, id = createDesignRowId()): SketchDesignRow {
  return {
    id,
    visible,
    params
  };
}

export function createSeedDesignRow(
  group: LayerParamGroup,
  type: SketchType,
  params: SketchParams,
  index = 0
): SketchDesignRow {
  const master = mergeSketchParams(type, params);
  return createDesignRow(pickLayerParamGroup(master, group), true, createSeedDesignRowId(group, index));
}

/** Seed one default row per design group from sketch params (stable ids for form defaults). */
export function seedSketchDesignRows(type: SketchType, params: SketchParams): SketchDesignRowsByGroup {
  const master = mergeSketchParams(type, params);
  const designRows: SketchDesignRowsByGroup = {};

  for (const group of LAYER_PARAM_GROUPS) {
    designRows[group] = [createSeedDesignRow(group, type, master)];
  }

  return designRows;
}

/** First visible row in list order (top wins); falls back to the first row. */
export function resolveActiveDesignRow(rows: SketchDesignRow[] | undefined): SketchDesignRow | null {
  if (!rows?.length) {
    return null;
  }

  return rows.find((row) => row.visible) ?? rows[0] ?? null;
}

export function resolveDesignGroupParams(
  group: LayerParamGroup,
  designRows: SketchDesignRowsByGroup | undefined,
  fallbackParams: SketchParams
): Partial<SketchParams> {
  const activeRow = resolveActiveDesignRow(designRows?.[group]);
  if (!activeRow) {
    return pickLayerParamGroup(fallbackParams, group);
  }

  return pickLayerParamGroup({ ...fallbackParams, ...activeRow.params }, group);
}

export function applyDesignRowsToParams(
  type: SketchType,
  params: SketchParams,
  designRows: SketchDesignRowsByGroup | undefined
): SketchParams {
  if (!designRows) {
    return params;
  }

  const resolved = { ...params };

  for (const group of LAYER_PARAM_GROUPS) {
    Object.assign(resolved, resolveDesignGroupParams(group, designRows, resolved));
  }

  return mergeSketchParams(type, resolved);
}

export function reorderDesignRows(
  rows: SketchDesignRow[],
  fromIndex: number,
  direction: 'up' | 'down'
): SketchDesignRow[] {
  const toIndex = direction === 'up' ? fromIndex - 1 : fromIndex + 1;
  if (fromIndex < 0 || fromIndex >= rows.length || toIndex < 0 || toIndex >= rows.length) {
    return rows;
  }

  const next = [...rows];
  [next[fromIndex], next[toIndex]] = [next[toIndex]!, next[fromIndex]!];
  return next;
}

export function duplicateDesignRow(row: SketchDesignRow): SketchDesignRow {
  return {
    id: createDesignRowId(),
    visible: true,
    params: structuredClone(row.params)
  };
}

export function ensureDesignRowsForGroup(
  group: LayerParamGroup,
  type: SketchType,
  params: SketchParams,
  designRows: SketchDesignRowsByGroup | undefined
): SketchDesignRow[] {
  const existing = designRows?.[group];
  if (existing && existing.length > 0) {
    return existing;
  }

  return [createSeedDesignRow(group, type, params)];
}

export function designGroupLabel(group: LayerParamGroup, index: number): string {
  const title = group.charAt(0).toUpperCase() + group.slice(1);
  return `${title} ${index + 1}`;
}
