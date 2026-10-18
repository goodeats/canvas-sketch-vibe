import {
  createSeedDesignRow,
  layerHasDesignRows,
  mergeLayerDesignRowsGroup,
  migrateLayerFromSketchDesignRows,
  resolveDesignGroupParams,
  seedLayerDesignRowsFromResolved
} from './design-rows.js';
import type {
  LayerOverrides,
  LayerParamGroup,
  SketchDesignRowsByGroup,
  SketchLayer,
  SketchParams,
  SketchType
} from './types.js';
import { mergeSketchParams } from './utils.js';

export const LAYER_PARAM_GROUPS = [
  'layout',
  'palette',
  'size',
  'fill',
  'stroke',
  'line',
  'rotate'
] as const satisfies readonly LayerParamGroup[];

/** Params always owned by the sketch (canvas dimensions, scene lighting). Layer frame/image fields live on `SketchLayer` directly. */
export const SKETCH_LEVEL_PARAM_KEYS = [
  'canvasWidth',
  'canvasHeight',
  'backgroundTop',
  'backgroundBottom',
  'accentColor',
  'ambientLight',
  'keyLightIntensity',
  'fillLightIntensity',
  'fogNear',
  'fogFar',
  'driftSpeed'
] as const satisfies readonly (keyof SketchParams)[];

export const LAYER_PARAM_GROUP_KEYS: Record<LayerParamGroup, readonly (keyof SketchParams)[]> = {
  layout: ['layoutStyle', 'layoutRows', 'layoutColumns', 'triangleCount', 'placementMode', 'bandCount'],
  palette: ['palette'],
  size: ['sizeMin', 'sizeMax', 'sizeFormat', 'sizeBasis', 'spread'],
  fill: ['fillBasis', 'fillColor', 'opacityMin', 'opacityMax'],
  stroke: ['strokeBasis', 'strokeColor'],
  line: ['lineWidth', 'lineFormat', 'lineBasis'],
  rotate: ['rotateBasis', 'rotationValue', 'rotationRange', 'rotations', 'tiltRange', 'depthMin', 'depthMax']
};

export function createDefaultLayerOverrides(allOverride = false): LayerOverrides {
  return {
    layout: allOverride,
    palette: allOverride,
    size: allOverride,
    fill: allOverride,
    stroke: allOverride,
    line: allOverride,
    rotate: allOverride
  };
}

export function isLayerOverrides(value: unknown): value is LayerOverrides {
  if (!value || typeof value !== 'object') {
    return false;
  }

  return LAYER_PARAM_GROUPS.every((group) => typeof (value as LayerOverrides)[group] === 'boolean');
}

export function pickLayerParamGroup(
  params: Partial<SketchParams>,
  group: LayerParamGroup
): Partial<SketchParams> {
  const picked: Partial<SketchParams> = {};

  for (const key of LAYER_PARAM_GROUP_KEYS[group]) {
    if (params[key] !== undefined) {
      (picked as Record<string, unknown>)[key] = params[key];
    }
  }

  return picked;
}

export function stripNonOverriddenParams(
  params: Partial<SketchParams>,
  overrides: LayerOverrides
): Partial<SketchParams> {
  const result: Partial<SketchParams> = { ...params };

  for (const group of LAYER_PARAM_GROUPS) {
    if (overrides[group]) {
      continue;
    }

    for (const key of LAYER_PARAM_GROUP_KEYS[group]) {
      delete (result as Record<string, unknown>)[key];
    }
  }

  return result;
}

function groupValuesEqual(master: SketchParams, layer: SketchParams, group: LayerParamGroup): boolean {
  return LAYER_PARAM_GROUP_KEYS[group].every((key) => {
    const masterValue = master[key];
    const layerValue = layer[key];

    if (Array.isArray(masterValue) && Array.isArray(layerValue)) {
      return JSON.stringify(masterValue) === JSON.stringify(layerValue);
    }

    return masterValue === layerValue;
  });
}

/** Compare layer params to sketch defaults and produce sparse overrides. */
export function deriveLayerOverrides(
  type: SketchType,
  sketchParams: SketchParams,
  layer: Pick<SketchLayer, 'overrides' | 'params'>
): Pick<SketchLayer, 'overrides' | 'params'> {
  if (isLayerOverrides(layer.overrides)) {
    return {
      overrides: layer.overrides,
      params: stripNonOverriddenParams(layer.params, layer.overrides)
    };
  }

  const master = mergeSketchParams(type, sketchParams);
  const mergedLayer = mergeSketchParams(type, layer.params);
  const overrides = createDefaultLayerOverrides(false);
  const params: Partial<SketchParams> = {};

  for (const group of LAYER_PARAM_GROUPS) {
    if (groupValuesEqual(master, mergedLayer, group)) {
      continue;
    }

    overrides[group] = true;
    Object.assign(params, pickLayerParamGroup(mergedLayer, group));
  }

  return { overrides, params };
}

/** Seed override params for a group from sketch defaults. */
export function seedLayerGroupFromSketch(
  type: SketchType,
  sketchParams: SketchParams,
  group: LayerParamGroup
): Partial<SketchParams> {
  const master = mergeSketchParams(type, sketchParams);
  return pickLayerParamGroup(master, group);
}

/** Apply inherit/override for one param group on a layer (shared by inspector toggle and design-row edits). */
export function applyLayerGroupOverride(
  type: SketchType,
  sketchParams: SketchParams,
  layer: SketchLayer,
  group: LayerParamGroup,
  overridden: boolean
): Pick<SketchLayer, 'overrides' | 'params'> {
  const overrides = layer.overrides ?? createDefaultLayerOverrides(false);
  const layerParams = layer.params ?? {};
  const nextOverrides = { ...overrides, [group]: overridden };
  let nextLayerParams = { ...layerParams };

  if (overridden) {
    nextLayerParams = {
      ...nextLayerParams,
      ...seedLayerGroupFromSketch(type, sketchParams, group)
    };
  } else {
    for (const key of LAYER_PARAM_GROUP_KEYS[group]) {
      delete (nextLayerParams as Record<string, unknown>)[key];
    }
  }

  return {
    overrides: nextOverrides,
    params: stripNonOverriddenParams(nextLayerParams, nextOverrides)
  };
}

/** Resolve effective draw params for one layer (sketch defaults + layer overrides + design rows). */
export function resolveLayerParams(
  type: SketchType,
  sketchParams: SketchParams,
  layer: SketchLayer,
  sketchDesignRows?: SketchDesignRowsByGroup
): SketchParams {
  const master = mergeSketchParams(type, sketchParams);
  const overrides = layer.overrides ?? createDefaultLayerOverrides(false);
  const resolved: SketchParams = { ...master };

  for (const group of LAYER_PARAM_GROUPS) {
    if (!overrides[group]) {
      const groupParams = resolveDesignGroupParams(group, sketchDesignRows, resolved);
      Object.assign(resolved, groupParams);
      continue;
    }

    const sketchGroup = pickLayerParamGroup(master, group);
    const layerGroup = pickLayerParamGroup(mergeSketchParams(type, layer.params), group);
    Object.assign(resolved, sketchGroup, layerGroup);

    const groupParams = resolveDesignGroupParams(group, layer.designRows, resolved);
    Object.assign(resolved, groupParams);
  }

  for (const key of SKETCH_LEVEL_PARAM_KEYS) {
    Object.assign(resolved, { [key]: master[key] });
  }

  return resolved;
}

export function isLayerGroupOverridden(layer: SketchLayer, group: LayerParamGroup): boolean {
  return layer.overrides?.[group] ?? false;
}

/**
 * Multi-layer inspector always edits `layers[i].designRows`. Legacy sketches often lack
 * those rows (and keep inherit=true), which leaves design panels empty. Seed missing rows
 * and enable overrides for groups that have rows.
 */
export function ensureMultiLayerDesignRows(
  type: SketchType,
  sketchParams: SketchParams,
  layers: SketchLayer[],
  sketchDesignRows: SketchDesignRowsByGroup
): SketchLayer[] {
  if (layers.length <= 1) {
    return layers;
  }

  return layers.map((layer, index) => {
    let next = layer;

    if (!layerHasDesignRows(next)) {
      if (index === 0) {
        next = migrateLayerFromSketchDesignRows(type, sketchParams, next, sketchDesignRows);
      }

      if (!layerHasDesignRows(next)) {
        next = {
          ...next,
          designRows: seedLayerDesignRowsFromResolved(type, sketchParams, next, sketchDesignRows)
        };
      }
    }

    let overrides = next.overrides ?? createDefaultLayerOverrides(false);
    let params = next.params ?? {};
    let designRows = next.designRows;
    let changed = next !== layer;

    for (const group of LAYER_PARAM_GROUPS) {
      const groupRows = designRows?.[group];
      if (!groupRows?.length) {
        if (!overrides[group]) {
          continue;
        }

        const resolved = resolveLayerParams(
          type,
          sketchParams,
          { ...next, overrides, params, designRows },
          sketchDesignRows
        );
        designRows = mergeLayerDesignRowsGroup(designRows, group, [
          createSeedDesignRow(group, type, resolved)
        ]);
        changed = true;
        continue;
      }

      if (overrides[group]) {
        continue;
      }

      const state = applyLayerGroupOverride(
        type,
        sketchParams,
        { ...next, overrides, params, designRows },
        group,
        true
      );
      overrides = state.overrides ?? overrides;
      params = state.params ?? params;
      changed = true;
    }

    if (!changed) {
      return layer;
    }

    return {
      ...next,
      overrides,
      params,
      designRows
    };
  });
}
