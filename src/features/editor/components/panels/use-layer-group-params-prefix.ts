import type { SketchDraft, SketchParams } from '@shared/sketch';
import {
  applyLayerGroupOverride,
  createSeedDesignRow,
  type LayerParamGroup,
  mergeLayerDesignRowsGroup,
  resolveActiveLayerIndex,
  resolveLayerParams
} from '@shared/sketch';
import { useMemo } from 'react';
import { useFormContext } from 'react-hook-form';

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
    if (!layer) {
      return;
    }

    const type = getValues('type');
    const sketchParams = getValues('params');
    const sketchDesignRows = getValues('designRows');
    const nextLayerState = applyLayerGroupOverride(type, sketchParams, layer, group, nextOverridden);

    let designRows = layer.designRows;
    if (nextOverridden && !designRows?.[group]?.length) {
      const sketchGroupRows = sketchDesignRows?.[group];
      const fallback = resolveLayerParams(
        type,
        sketchParams,
        { ...layer, ...nextLayerState },
        sketchDesignRows
      );
      const seeded = sketchGroupRows?.length
        ? structuredClone(sketchGroupRows)
        : [createSeedDesignRow(group, type, fallback)];
      designRows = mergeLayerDesignRowsGroup(designRows, group, seeded);
    }

    setValue(
      `layers.${index}`,
      {
        ...layer,
        ...nextLayerState,
        designRows
      },
      { shouldDirty: true, shouldTouch: true }
    );
  };
}

/** Multi-layer sketches store design rows per layer; enable override so preview matches inspector edits. */
export function ensureLayerGroupOverride(
  getValues: () => SketchDraft,
  setValue: (
    name: `layers.${number}`,
    value: SketchDraft['layers'][number],
    options?: { shouldDirty?: boolean }
  ) => void,
  layerIndex: number,
  group: LayerParamGroup,
  options?: { shouldDirty?: boolean }
): void {
  const draft = getValues();
  const layers = draft.layers ?? [];
  if (layers.length <= 1) {
    return;
  }

  const layer = layers[layerIndex];
  if (!layer || layer.overrides?.[group]) {
    return;
  }

  const nextLayerState = applyLayerGroupOverride(draft.type, draft.params, layer, group, true);
  setValue(
    `layers.${layerIndex}`,
    { ...layer, ...nextLayerState, designRows: layer.designRows },
    { shouldDirty: options?.shouldDirty ?? true }
  );
}
