import { layerHasVisibleSourceImages, type SketchDraft, type SketchLayer } from '@shared/sketch';
import { useCallback } from 'react';
import { type FieldPath, useFormContext, useWatch } from 'react-hook-form';
import { useActiveLayerIndex } from './use-layer-group-params-prefix';

type LayerFieldKey = keyof Pick<
  SketchLayer,
  | 'frameX'
  | 'frameY'
  | 'frameWidth'
  | 'frameHeight'
  | 'sourceImage'
  | 'sourceImages'
  | 'imageFit'
  | 'imageHideInOutput'
  | 'tone'
>;

export function useActiveLayer(): SketchLayer | undefined {
  const { control } = useFormContext<SketchDraft>();
  const index = useActiveLayerIndex();
  return useWatch({ control, name: `layers.${index}` as FieldPath<SketchDraft> }) as SketchLayer | undefined;
}

export function useLayerFieldBinding<K extends LayerFieldKey>(name: K) {
  const { control, setValue } = useFormContext<SketchDraft>();
  const index = useActiveLayerIndex();
  const fieldPath = `layers.${index}.${name}` as FieldPath<SketchDraft>;
  const value = useWatch({ control, name: fieldPath }) as SketchLayer[K];
  const onChange = useCallback(
    (next: SketchLayer[K]) => {
      setValue(fieldPath, next, { shouldDirty: true });
    },
    [fieldPath, setValue]
  );

  return { value, onChange, layerIndex: index };
}

export function useActiveLayerHasSourceImage(): boolean {
  const layer = useActiveLayer();
  return layer ? layerHasVisibleSourceImages(layer) : false;
}
