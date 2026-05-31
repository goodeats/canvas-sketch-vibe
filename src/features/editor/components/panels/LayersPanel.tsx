import { ChevronDownIcon, ChevronUpIcon, EyeIcon, EyeOffIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { Controller, useFormContext } from 'react-hook-form';
import { createSketchLayer, reorderSketchLayers, resolveActiveLayerIndex } from '@shared/sketch';
import type { SketchDraft } from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InspectorPanel } from './InspectorPanel';

export function LayersPanel() {
  const { control, watch, getValues, reset } = useFormContext<SketchDraft>();
  const layers = watch('layers') ?? [];
  const activeLayerId = watch('activeLayerId');
  const sketchType = watch('type');

  const selectLayer = (layerId: string, layerList = getValues('layers') ?? []) => {
    const index = layerList.findIndex((layer) => layer.id === layerId);
    if (index < 0) {
      return;
    }

    reset(
      {
        ...getValues(),
        activeLayerId: layerId,
        params: layerList[index].params
      },
      { keepDirty: true }
    );
  };

  const addLayer = () => {
    const currentValues = getValues();
    const currentLayers = currentValues.layers ?? [];
    const currentActiveIndex = resolveActiveLayerIndex({
      layers: currentLayers,
      activeLayerId: currentValues.activeLayerId
    });
    const activeParams = currentLayers[currentActiveIndex]?.params ?? currentValues.params;
    const nextLayer = createSketchLayer(`Layer ${currentLayers.length + 1}`, sketchType, activeParams);
    const nextLayers = [...currentLayers, nextLayer];

    reset(
      {
        ...currentValues,
        layers: nextLayers,
        activeLayerId: nextLayer.id,
        params: nextLayer.params
      },
      { keepDirty: true }
    );
  };

  const removeLayer = (layerId: string) => {
    const currentValues = getValues();
    const currentLayers = currentValues.layers ?? [];
    if (currentLayers.length <= 1) {
      return;
    }

    const nextLayers = currentLayers.filter((layer) => layer.id !== layerId);
    const nextActiveLayerId = layerId === currentValues.activeLayerId
      ? nextLayers[0].id
      : currentValues.activeLayerId;
    const nextActiveIndex = nextLayers.findIndex((layer) => layer.id === nextActiveLayerId);

    reset(
      {
        ...currentValues,
        layers: nextLayers,
        activeLayerId: nextActiveLayerId,
        params: nextLayers[nextActiveIndex]?.params ?? currentValues.params
      },
      { keepDirty: true }
    );
  };

  const moveLayer = (index: number, direction: 'up' | 'down') => {
    const currentValues = getValues();
    const currentLayers = currentValues.layers ?? [];
    const nextLayers = reorderSketchLayers(currentLayers, index, direction);

    if (nextLayers === currentLayers) {
      return;
    }

    reset(
      {
        ...currentValues,
        layers: nextLayers
      },
      { keepDirty: true }
    );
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
              <div className="flex shrink-0 flex-col">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-5"
                  aria-label={`Move ${layer.name} up`}
                  disabled={index === 0}
                  onClick={() => moveLayer(index, 'up')}
                >
                  <ChevronUpIcon className="size-3" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-5"
                  aria-label={`Move ${layer.name} down`}
                  disabled={index === layers.length - 1}
                  onClick={() => moveLayer(index, 'down')}
                >
                  <ChevronDownIcon className="size-3" />
                </Button>
              </div>
              <Controller
                name={`layers.${index}.name`}
                control={control}
                render={({ field }) => (
                  <Input
                    {...field}
                    className={`h-7 min-w-0 flex-1 px-1.5 text-xs ${
                      isActive ? 'border-primary/30 bg-background' : 'border-transparent bg-transparent'
                    }`}
                    aria-label={`Layer name for ${layer.name}`}
                    onFocus={() => {
                      if (!isActive) {
                        selectLayer(layer.id);
                      }
                    }}
                  />
                )}
              />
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
