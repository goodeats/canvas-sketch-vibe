import type { SketchDraft } from '@shared/sketch';
import {
  applyLayerGroupOverride,
  createDefaultLayerOverrides,
  createSketchLayer,
  LAYER_PARAM_GROUPS,
  migrateLayerFromSketchDesignRows,
  reorderSketchLayers,
  seedLayerDesignRowsFromResolved
} from '@shared/sketch';
import { PlusIcon } from 'lucide-react';
import { Controller, useFormContext } from 'react-hook-form';
import { DesignVariantFieldGroup, DesignVariantRow } from '@/components/sidebar';
import { INSPECTOR_ROW_H, inspectorRowInputClass } from '@/components/sidebar/inspector-row-surface';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { InspectorPanel } from './inspector-panel';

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
    const baseLayer = createSketchLayer(`Layer ${currentLayers.length + 1}`, sketchType);
    const designRows = seedLayerDesignRowsFromResolved(
      sketchType,
      currentValues.params,
      baseLayer,
      currentValues.designRows
    );
    let nextLayer = { ...baseLayer, designRows };
    let overrides = nextLayer.overrides ?? createDefaultLayerOverrides(false);

    if (currentLayers.length >= 1) {
      for (const group of LAYER_PARAM_GROUPS) {
        const nextState = applyLayerGroupOverride(
          sketchType,
          currentValues.params,
          { ...nextLayer, overrides },
          group,
          true
        );
        overrides = nextState.overrides ?? overrides;
        nextLayer = { ...nextLayer, ...nextState };
      }
    }

    let migratedLayers = currentLayers;

    if (currentLayers.length === 1) {
      let layer0 = migrateLayerFromSketchDesignRows(
        sketchType,
        currentValues.params,
        currentLayers[0]!,
        currentValues.designRows
      );
      let overrides = layer0.overrides ?? createDefaultLayerOverrides(false);

      if (currentValues.designRows) {
        for (const group of LAYER_PARAM_GROUPS) {
          if (!currentValues.designRows[group]?.length) {
            continue;
          }

          const nextState = applyLayerGroupOverride(
            sketchType,
            currentValues.params,
            { ...layer0, overrides },
            group,
            true
          );
          overrides = nextState.overrides ?? overrides;
          layer0 = { ...layer0, ...nextState, overrides };
        }
      }

      migratedLayers = [layer0];
    }

    const nextLayers = [...migratedLayers, nextLayer];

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
    const nextActiveLayerId =
      layerId === currentValues.activeLayerId ? nextLayers[0].id : currentValues.activeLayerId;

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
                    primary={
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
                    }
                  />
                </DesignVariantRow>
              )}
            />
          );
        })}

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-0.5 h-7 w-fit text-xs"
          onClick={addLayer}
        >
          <PlusIcon data-icon="inline-start" />
          Add layer
        </Button>
      </div>
    </InspectorPanel>
  );
}
