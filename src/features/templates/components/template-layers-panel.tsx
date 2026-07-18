import type { TemplateDocument, TemplateLayer } from '@shared/templates';
import {
  addTemplateLayer,
  removeTemplateLayer,
  reorderTemplateLayers,
  setActiveTemplateLayer
} from '@shared/templates';
import {
  DesignVariantFieldGroup,
  DesignVariantRow,
  ListDesignPanel,
  ListDesignPanelAddButton
} from '@/components/sidebar';
import { INSPECTOR_ROW_H, inspectorRowInputClass } from '@/components/sidebar/inspector-row-surface';
import { cn } from '@/lib/utils';

interface TemplateLayersPanelProps {
  document: TemplateDocument;
  onChange: (document: TemplateDocument) => void;
}

export function TemplateLayersPanel({ document, onChange }: TemplateLayersPanelProps) {
  const moveLayer = (index: number, direction: -1 | 1) => {
    const nextLayers = reorderTemplateLayers(document.layers, index, direction);
    if (nextLayers === document.layers) {
      return;
    }

    onChange({ ...document, layers: nextLayers });
  };

  const updateLayer = (layerId: string, patch: Partial<TemplateLayer>) => {
    onChange({
      ...document,
      layers: document.layers.map((layer) =>
        layer.id === layerId ? { ...layer, ...patch, id: layer.id } : layer
      )
    });
  };

  return (
    <ListDesignPanel
      title="Layers"
      footer={(
        <p className="px-0.5 text-[11px] leading-snug text-muted-foreground">
          Layers composite bottom → top. Select a layer to edit its shape, size, and draw path.
        </p>
      )}
      headerActions={(
        <ListDesignPanelAddButton
          label="Add layer"
          onClick={() => onChange(addTemplateLayer(document))}
        />
      )}
    >
      <div className="space-y-0.5">
        {document.layers.map((layer, index) => {
          const isActive = layer.id === document.activeLayerId;

          return (
            <DesignVariantRow
              key={layer.id}
              className={cn(isActive && 'rounded-md bg-primary/5 px-0.5')}
              reorder={{
                canMoveUp: index > 0,
                canMoveDown: index < document.layers.length - 1,
                onMoveUp: () => moveLayer(index, -1),
                onMoveDown: () => moveLayer(index, 1)
              }}
              visible={layer.visible}
              onVisibleChange={(visible) => updateLayer(layer.id, { visible })}
              onDelete={() => onChange(removeTemplateLayer(document, layer.id))}
              canDelete={document.layers.length > 1}
              actionsRailClassName="w-[3rem]"
            >
              <DesignVariantFieldGroup
                className={cn(isActive && 'border-primary/40')}
                primary={(
                  <input
                    id={`template-layer-name-${layer.id}`}
                    className={cn(INSPECTOR_ROW_H, inspectorRowInputClass, 'min-w-0 flex-1 px-2')}
                    aria-label={`Layer name for ${layer.name}`}
                    value={layer.name}
                    onFocus={() => {
                      if (!isActive) {
                        onChange(setActiveTemplateLayer(document, layer.id));
                      }
                    }}
                    onChange={(event) => updateLayer(layer.id, { name: event.target.value })}
                  />
                )}
                secondary={(
                  <span className="truncate px-2 text-xs tabular-nums text-muted-foreground">
                    {layer.sides}∠ · {layer.steps.length}
                  </span>
                )}
              />
            </DesignVariantRow>
          );
        })}
      </div>
    </ListDesignPanel>
  );
}
