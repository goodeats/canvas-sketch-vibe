import { EyeIcon, EyeOffIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { Controller, useFormContext } from 'react-hook-form';
import { createSketchLayer, resolveActiveLayerIndex } from '@shared/sketch';
import type { SketchDraft } from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { InspectorPanel } from './InspectorPanel';

export function LayersPanel() {
  const { control, watch, setValue, getValues } = useFormContext<SketchDraft>();
  const layers = watch('layers');
  const activeLayerId = watch('activeLayerId');
  const sketchType = watch('type');
  const activeIndex = resolveActiveLayerIndex({ layers, activeLayerId });

  const selectLayer = (layerId: string) => {
    const index = layers.findIndex((layer) => layer.id === layerId);
    if (index < 0) {
      return;
    }

    setValue('activeLayerId', layerId, { shouldDirty: true });
    setValue('params', layers[index].params, { shouldDirty: true });
  };

  const addLayer = () => {
    const activeParams = layers[activeIndex]?.params ?? getValues('params');
    const nextLayer = createSketchLayer(`Layer ${layers.length + 1}`, sketchType, activeParams);
    setValue('layers', [...layers, nextLayer], { shouldDirty: true });
    selectLayer(nextLayer.id);
  };

  const removeLayer = (layerId: string) => {
    if (layers.length <= 1) {
      return;
    }

    const nextLayers = layers.filter((layer) => layer.id !== layerId);
    setValue('layers', nextLayers, { shouldDirty: true });

    if (layerId === activeLayerId) {
      selectLayer(nextLayers[0].id);
    }
  };

  return (
    <InspectorPanel title="Layers">
      <div className="flex w-full flex-col gap-1.5">
        {layers.map((layer, index) => {
          const isActive = layer.id === activeLayerId;

          return (
            <div
              key={layer.id}
              className={`flex items-center gap-1 rounded-md border px-1.5 py-1 ${
                isActive ? 'border-primary/50 bg-primary/5' : 'border-border/60'
              }`}
            >
              <button
                type="button"
                className="min-w-0 flex-1 truncate text-left text-xs font-medium"
                onClick={() => selectLayer(layer.id)}
              >
                {layer.name}
              </button>
              <Controller
                name={`layers.${index}.visible`}
                control={control}
                render={({ field }) => (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-6 shrink-0"
                    aria-label={field.value ? 'Hide layer' : 'Show layer'}
                    onClick={() => field.onChange(!field.value)}
                  >
                    {field.value ? <EyeIcon className="size-3.5" /> : <EyeOffIcon className="size-3.5" />}
                  </Button>
                )}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-6 shrink-0"
                aria-label={`Remove ${layer.name}`}
                disabled={layers.length <= 1}
                onClick={() => removeLayer(layer.id)}
              >
                <Trash2Icon className="size-3.5" />
              </Button>
            </div>
          );
        })}

        <Button type="button" variant="outline" size="sm" className="h-7 w-fit text-xs" onClick={addLayer}>
          <PlusIcon data-icon="inline-start" />
          Add layer
        </Button>
      </div>
    </InspectorPanel>
  );
}
