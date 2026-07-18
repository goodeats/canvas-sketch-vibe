import { useCallback, useMemo } from 'react';
import { useFormContext, useWatch, type FieldPath } from 'react-hook-form';
import type { LayerParamGroup, SketchDraft, SketchParams } from '@shared/sketch';
import { maybeEnsureLayerOverrideForDesignRowEdit } from './ensure-design-row-layer-override';

export type ParamsPath = 'params' | `layers.${number}.params` | DesignRowParamsPath;

export type DesignRowParamsPath =
  | `designRows.${LayerParamGroup}.${number}.params`
  | `layers.${number}.designRows.${LayerParamGroup}.${number}.params`;

type ParamKey = keyof SketchParams;

export type ParamBinding<K extends ParamKey = ParamKey> = {
  value: SketchParams[K];
  onChange: (value: SketchParams[K]) => void;
};

export function useParamBinding<K extends ParamKey>(paramsPrefix: ParamsPath, name: K): ParamBinding<K> {
  const { control, getValues, setValue } = useFormContext<SketchDraft>();
  const fieldPath = `${paramsPrefix}.${name}` as FieldPath<SketchDraft>;
  const value = useWatch({ control, name: fieldPath }) as SketchParams[K];
  const onChange = useCallback(
    (next: SketchParams[K]) => {
      maybeEnsureLayerOverrideForDesignRowEdit(getValues, setValue, fieldPath);
      setValue(fieldPath, next, { shouldDirty: true });
    },
    [fieldPath, getValues, setValue]
  );

  return { value, onChange };
}

export function useParamBindings<const K extends ParamKey>(
  paramsPrefix: ParamsPath,
  ...keys: K[]
): { [Key in K]: ParamBinding<Key> } {
  const { control, getValues, setValue } = useFormContext<SketchDraft>();
  const fieldPaths = useMemo(
    () => keys.map((key) => `${paramsPrefix}.${key}` as FieldPath<SketchDraft>),
    [keys, paramsPrefix]
  );
  const watchedValues = useWatch({ control, name: fieldPaths });

  return useMemo(() => {
    const bindings = {} as { [Key in K]: ParamBinding<Key> };

    keys.forEach((key, index) => {
      const fieldPath = fieldPaths[index]!;
      const value = Array.isArray(watchedValues) ? watchedValues[index] : watchedValues;

      bindings[key] = {
        value: value as SketchParams[typeof key],
        onChange: (next) => {
          maybeEnsureLayerOverrideForDesignRowEdit(getValues, setValue, fieldPath);
          setValue(fieldPath, next, { shouldDirty: true });
        }
      };
    });

    return bindings;
  }, [fieldPaths, getValues, keys, setValue, watchedValues]);
}
