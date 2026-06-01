import { useMemo } from 'react';
import { useFormContext } from 'react-hook-form';
import { sketchTypes, type SketchDraft, type SketchListItem } from '@shared/sketch';
import { DesignPanelStack } from './InspectorPanel';
import { DESIGN_PANEL_REGISTRY, renderDesignPanel, type DesignPanelRenderContext } from './designPanelRegistry';
import { LayersPanel } from './LayersPanel';
import { useLayerGroupParamsPrefix } from './useLayerGroupParamsPrefix';

interface DesignPanelsProps {
  selectedSketch: SketchListItem | null;
}

export function DesignPanels({ selectedSketch }: DesignPanelsProps) {
  const { watch } = useFormContext<SketchDraft>();
  const sketchType = watch('type');
  const isLayered = sketchTypes[sketchType]?.layered ?? false;
  const layoutParamsPath = useLayerGroupParamsPrefix('layout');
  const sizeParamsPath = useLayerGroupParamsPrefix('size');
  const paletteParamsPath = useLayerGroupParamsPrefix('palette');
  const fillParamsPath = useLayerGroupParamsPrefix('fill');
  const strokeParamsPath = useLayerGroupParamsPrefix('stroke');
  const lineParamsPath = useLayerGroupParamsPrefix('line');
  const rotateParamsPath = useLayerGroupParamsPrefix('rotate');

  const ctx = useMemo<DesignPanelRenderContext>(
    () => ({
      selectedSketch,
      isLayered,
      layoutParamsPath,
      sizeParamsPath,
      paletteParamsPath,
      fillParamsPath,
      strokeParamsPath,
      lineParamsPath,
      rotateParamsPath
    }),
    [
      selectedSketch,
      isLayered,
      layoutParamsPath,
      sizeParamsPath,
      paletteParamsPath,
      fillParamsPath,
      strokeParamsPath,
      lineParamsPath,
      rotateParamsPath
    ]
  );

  return (
    <DesignPanelStack>
      <LayersPanel />
      {DESIGN_PANEL_REGISTRY.filter((definition) => definition.visible?.(ctx) ?? true)
        .sort((left, right) => left.order - right.order)
        .map((definition) => renderDesignPanel(definition, ctx))}
    </DesignPanelStack>
  );
}
