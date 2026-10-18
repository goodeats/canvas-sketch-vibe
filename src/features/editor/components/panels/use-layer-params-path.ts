import type { SketchDraft } from '@shared/sketch';
import { resolveActiveLayerIndex } from '@shared/sketch';
import { useFormContext } from 'react-hook-form';

export function useLayerParamsPath(): `params` | `layers.${number}.params` {
  const { watch } = useFormContext<SketchDraft>();
  const index = resolveActiveLayerIndex({
    layers: watch('layers'),
    activeLayerId: watch('activeLayerId')
  });

  return `layers.${index}.params`;
}
