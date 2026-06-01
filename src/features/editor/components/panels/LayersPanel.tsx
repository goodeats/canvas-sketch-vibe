import { PlusIcon } from 'lucide-react';
import { Controller, useFormContext } from 'react-hook-form';
import { createSketchLayer, reorderSketchLayers } from '@shared/sketch';
import type { SketchDraft } from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { DesignVariantFieldGroup, DesignVariantRow } from '@/components/sidebar';
import { INSPECTOR_ROW_H, inspectorRowInputClass } from '@/components/sidebar/inspectorRowSurface';
import { cn } from '@/lib/utils';
import { InspectorPanel } from './InspectorPanel';

export function LayersPanel() {
  const { control, watch, getValues, reset } = useFormContext<SketchDraft>();
  const layers = watch('layers') ?? [];
  const activeLayerId = watch('activeLayerId');
  const sketchType = watch('type');

  const selectLayer = (layerId: string) => {
    reset(
      {
        ...getValues(),
        activeLayerId: layerId
      },
      { keepDirty: true }
    );
  };

  const addLayer = () => {
    const currentValues = getValues();
    const currentLayers = currentValues.layers ?? [];
    const nextLayer = createSketchLayer(`Layer ${currentLayers.length + 1}`, sketchType);
    const nextLayers = [...currentLayers, nextLayer];

    reset(
      {
        ...currentValues,
        layers: nextLayers,
        activeLayerId: nextLayer.id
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

    reset(
      {
        ...currentValues,
        layers: nextLayers,
        activeLayerId: nextActiveLayerId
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
      <div className="flex w-full flex-col gap-1">
        {layers.map((layer, index) => {
          const isActive = layer.id === activeLayerId;

          return (
            <Controller
              key={layer.id}
              name={`layers.${index}.visible`}
              control={control}
              render={({ field: visibleField }) => (
                <DesignVariantRow
                  className={cn(isActive && 'rounded-md bg-primary/5 px-0.5')}
                  reorder={{
                    canMoveUp: index > 0,
                    canMoveDown: index < layers.length - 1,
                    onMoveUp: () => moveLayer(index, 'up'),
                    onMoveDown: () => moveLayer(index, 'down')
                  }}
                  visible={visibleField.value}
                  onVisibleChange={visibleField.onChange}
                  onDelete={() => removeLayer(layer.id)}
                  canDelete={layers.length > 1}
                  actionsRailClassName="w-[3rem]"
                >
                  <DesignVariantFieldGroup
                    className={cn(isActive && 'border-primary/40')}
                    primary={(
                      <Controller
                        name={`layers.${index}.name`}
                        control={control}
                        render={({ field }) => (
                          <input
                            {...field}
                            id={`layer-name-${layer.id}`}
                            className={cn(INSPECTOR_ROW_H, inspectorRowInputClass, 'min-w-0 flex-1 px-2')}
                            aria-label={`Layer name for ${layer.name}`}
                            onFocus={() => {
                              if (!isActive) {
                                selectLayer(layer.id);
                              }
                            }}
                          />
                        )}
                      />
                    )}
                  />
                </DesignVariantRow>
              )}
            />
          );
        })}

        <Button type="button" variant="outline" size="sm" className="mt-0.5 h-7 w-fit text-xs" onClick={addLayer}>
          <PlusIcon data-icon="inline-start" />
          Add layer
        </Button>
      </div>
    </InspectorPanel>
  );
}
