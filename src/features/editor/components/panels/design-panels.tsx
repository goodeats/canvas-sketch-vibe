import { type SketchDocument, type SketchDraft, type SketchListItem, sketchTypes } from '@shared/sketch';
import { useMemo } from 'react';
import { useFormContext } from 'react-hook-form';
import {
  DESIGN_PANEL_REGISTRY,
  type DesignPanelRenderContext,
  renderDesignPanel
} from './design-panel-registry';
import { DesignPanelStack } from './inspector-panel';
import { LayersPanel } from './layers-panel';
import { useLayerGroupParamsPrefix } from './use-layer-group-params-prefix';

interface DesignPanelsProps {
  previewSketch: SketchDocument;
  persistedSketch: SketchListItem | null;
}

export function DesignPanels({ previewSketch, persistedSketch }: DesignPanelsProps) {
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
      previewSketch,
      persistedSketch,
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
      previewSketch,
      persistedSketch,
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
