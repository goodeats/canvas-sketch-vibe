import type { TemplateDocument, TemplateLayer } from '@shared/templates';
import {
  getActiveTemplateLayer,
  isCircumcirclePolygonSteps,
  polygonBowOffset,
  polygonFlatInset,
  retargetCircumcircleSides,
  updateActiveTemplateLayer
} from '@shared/templates';
import {
  DesignRowNumberValue,
  DesignVariantFieldGroup,
  ListDesignPanel,
  SidebarPanelStack
} from '@/components/sidebar';
import { TemplateLayersPanel } from './TemplateLayersPanel';
import { TemplateStepsPanel } from './TemplateStepsPanel';

interface TemplateDocumentPanelProps {
  document: TemplateDocument;
  onChange: (document: TemplateDocument) => void;
  highlightedStepIndex?: number | null;
  onHighlightedStepIndexChange?: (index: number | null) => void;
}

function clampInset(value: number): number {
  return Math.max(0.1, Math.min(1, value));
}

export function TemplateDocumentPanel({
  document,
  onChange,
  highlightedStepIndex = null,
  onHighlightedStepIndexChange
}: TemplateDocumentPanelProps) {
  const activeLayer = getActiveTemplateLayer(document);

  if (!activeLayer) {
    return null;
  }

  const flatInset = polygonFlatInset(activeLayer.sides);
  const bowOffset = polygonBowOffset(activeLayer.sides, activeLayer.inset);
  const usesCircumcircleWalk = isCircumcirclePolygonSteps(activeLayer.steps, activeLayer.sides);

  const updateActiveLayer = (patch: Partial<TemplateLayer>) => {
    onChange(updateActiveTemplateLayer(document, patch));
  };

  const handleSidesChange = (sides: number) => {
    if (usesCircumcircleWalk) {
      onChange(
        updateActiveTemplateLayer(document, retargetCircumcircleSides(activeLayer, sides))
      );
      return;
    }

    updateActiveLayer({ sides: Math.max(3, Math.min(24, Math.round(sides))) });
  };

  const handleInsetChange = (inset: number) => {
    updateActiveLayer({ inset: clampInset(inset) });
  };

  const handleBowChange = (bow: number) => {
    updateActiveLayer({ inset: clampInset(flatInset + bow) });
  };

  const handleLayerChange = (layer: TemplateLayer) => {
    onChange(updateActiveTemplateLayer(document, layer));
  };

  return (
    <SidebarPanelStack>
      <TemplateLayersPanel document={document} onChange={onChange} />

      <ListDesignPanel title={`Shape · ${activeLayer.name}`}>
        <div className="space-y-0.5">
          <DesignVariantFieldGroup
            primary={(
              <DesignRowNumberValue
                id="template-size"
                value={activeLayer.size}
                onValueChange={(size) => updateActiveLayer({ size: Math.max(8, size) })}
                prefix="Size"
                inputProps={{ min: 8, max: 400, step: 1, 'aria-label': 'Size' }}
              />
            )}
          />

          <DesignVariantFieldGroup
            primary={(
              <DesignRowNumberValue
                id="template-sides"
                value={activeLayer.sides}
                onValueChange={handleSidesChange}
                prefix="Sides"
                inputProps={{ min: 3, max: 24, step: 1, 'aria-label': 'Sides' }}
              />
            )}
          />

          <DesignVariantFieldGroup
            primary={(
              <DesignRowNumberValue
                id="template-inset"
                value={activeLayer.inset}
                onValueChange={handleInsetChange}
                prefix="Inset"
                inputProps={{
                  min: 0.1,
                  max: 1,
                  step: 0.001,
                  'aria-label': 'Inset'
                }}
              />
            )}
            secondary={(
              <DesignRowNumberValue
                id="template-bow"
                value={bowOffset}
                onValueChange={handleBowChange}
                prefix="Bow"
                inputProps={{
                  min: -0.9,
                  max: 0.9,
                  step: 0.001,
                  'aria-label': 'Bow offset from flat'
                }}
              />
            )}
          />

          <p className="px-0.5 text-[11px] leading-snug text-muted-foreground">
            Flat for {activeLayer.sides} sides:{' '}
            <span className="font-mono tabular-nums">{flatInset.toFixed(3)}</span> (cos(π/
            {activeLayer.sides})). Size ÷ √3 → circumradius.
          </p>
        </div>
      </ListDesignPanel>

      <ListDesignPanel title="Rotation">
        <DesignVariantFieldGroup
          primary={(
            <DesignRowNumberValue
              id="template-rotation"
              value={activeLayer.rotationDeg}
              onValueChange={(rotationDeg) => updateActiveLayer({ rotationDeg })}
              prefix="Angle"
              suffix="°"
              inputProps={{ min: -180, max: 180, step: 1, 'aria-label': 'Rotation degrees' }}
            />
          )}
        />
      </ListDesignPanel>

      <TemplateStepsPanel
        layer={activeLayer}
        onLayerChange={handleLayerChange}
        highlightedStepIndex={highlightedStepIndex}
        onHighlightedStepIndexChange={onHighlightedStepIndexChange}
      />
    </SidebarPanelStack>
  );
}
