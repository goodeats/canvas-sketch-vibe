import { useCallback } from 'react';
import { useFormContext, useWatch, type FieldPath } from 'react-hook-form';
import type { SketchDraft, SketchParams } from '@shared/sketch';

export type ParamsPath = 'params' | `layers.${number}.params`;

type ParamKey = keyof SketchParams;

export function useParamBinding<K extends ParamKey>(paramsPrefix: ParamsPath, name: K) {
  const { control, setValue } = useFormContext<SketchDraft>();
  const fieldPath = `${paramsPrefix}.${name}` as FieldPath<SketchDraft>;
  const value = useWatch({ control, name: fieldPath }) as SketchParams[K];
  const onChange = useCallback(
    (next: SketchParams[K]) => {
      setValue(fieldPath, next, { shouldDirty: true });
    },
    [fieldPath, setValue]
  );

  return { value, onChange };
}
