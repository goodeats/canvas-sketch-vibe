import { useMemo } from 'react';
import { useFormContext } from 'react-hook-form';
import {
  createDefaultLayerOverrides,
  LAYER_PARAM_GROUP_KEYS,
  resolveActiveLayerIndex,
  resolveLayerParams,
  seedLayerGroupFromSketch,
  stripNonOverriddenParams,
  type LayerParamGroup
} from '@shared/sketch';
import type { SketchDraft, SketchParams } from '@shared/sketch';

type ParamsPath = 'params' | `layers.${number}.params`;

export function useActiveLayerIndex(): number {
  const { watch } = useFormContext<SketchDraft>();
  return resolveActiveLayerIndex({
    layers: watch('layers'),
    activeLayerId: watch('activeLayerId')
  });
}

export function useLayerGroupParamsPrefix(group: LayerParamGroup): ParamsPath {
  const { watch } = useFormContext<SketchDraft>();
  const index = useActiveLayerIndex();
  const isOverridden = watch(`layers.${index}.overrides.${group}`) ?? false;

  return isOverridden ? `layers.${index}.params` : 'params';
}

export function useLayerGroupOverridden(group: LayerParamGroup): boolean {
  const { watch } = useFormContext<SketchDraft>();
  const index = useActiveLayerIndex();
  return watch(`layers.${index}.overrides.${group}`) ?? false;
}

export function useResolvedActiveLayerParams(): SketchParams {
  const { watch } = useFormContext<SketchDraft>();
  const type = watch('type');
  const sketchParams = watch('params');
  const layers = watch('layers');
  const activeLayerId = watch('activeLayerId');

  const designRows = watch('designRows');

  return useMemo(() => {
    const index = resolveActiveLayerIndex({ layers, activeLayerId });
    const layer = layers[index];
    if (!layer) {
      return sketchParams;
    }

    return resolveLayerParams(type, sketchParams, layer, designRows);
  }, [activeLayerId, designRows, layers, sketchParams, type]);
}

export function useToggleLayerGroupOverride(group: LayerParamGroup) {
  const { getValues, setValue } = useFormContext<SketchDraft>();

  return (nextOverridden: boolean) => {
    const index = resolveActiveLayerIndex({
      layers: getValues('layers'),
      activeLayerId: getValues('activeLayerId')
    });
    const layer = getValues(`layers.${index}`);
    const type = getValues('type');
    const sketchParams = getValues('params');
    const overrides = layer?.overrides ?? createDefaultLayerOverrides(false);
    const layerParams = layer?.params ?? {};
    const nextOverrides = { ...overrides, [group]: nextOverridden };
    let nextLayerParams = { ...layerParams };

    if (nextOverridden) {
      nextLayerParams = {
        ...nextLayerParams,
        ...seedLayerGroupFromSketch(type, sketchParams, group)
      };
    } else {
      for (const key of LAYER_PARAM_GROUP_KEYS[group]) {
        delete (nextLayerParams as Record<string, unknown>)[key];
      }
    }

    setValue(
      `layers.${index}`,
      {
        ...layer,
        overrides: nextOverrides,
        params: stripNonOverriddenParams(nextLayerParams, nextOverrides)
      },
      { shouldDirty: true, shouldTouch: true }
    );
  };
}
