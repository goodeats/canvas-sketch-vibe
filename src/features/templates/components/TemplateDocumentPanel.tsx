import type { TemplateDocument, TemplateLayer } from '@shared/templates';
import {
  clampTemplateInset,
  describeInsetEdge,
  detectCircumcircleWalk,
  getActiveTemplateLayer,
  polygonFlatInset,
  rebuildCircumcircleWalkSteps,
  retargetCircumcircleSides,
  roundTemplateInset,
  updateActiveTemplateLayer
} from '@shared/templates';
import {
  DesignRowNumberValue,
  DesignVariantFieldGroup,
  SidebarPanel,
  SidebarPanelPopover,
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

  const flatInset = roundTemplateInset(polygonFlatInset(activeLayer.sides));
  const insetEdge = describeInsetEdge(activeLayer.sides, activeLayer.inset);
  const circumcircleWalk = detectCircumcircleWalk(activeLayer);

  const updateActiveLayer = (patch: Partial<TemplateLayer>) => {
    onChange(updateActiveTemplateLayer(document, patch));
  };

  const handleSidesChange = (sides: number) => {
    const nextSides = Math.max(3, Math.min(24, Math.round(sides)));

    if (circumcircleWalk?.kind === 'polygon') {
      onChange(
        updateActiveTemplateLayer(document, retargetCircumcircleSides(activeLayer, nextSides))
      );
      return;
    }

    updateActiveLayer({ sides: nextSides });
  };

  const handleInsetChange = (inset: number) => {
    const nextInset = clampTemplateInset(inset);
    const patch: Partial<TemplateLayer> = { inset: nextInset };

    if (circumcircleWalk?.kind === 'star') {
      patch.steps = rebuildCircumcircleWalkSteps(
        { ...activeLayer, inset: nextInset },
        circumcircleWalk
      );
    }

    updateActiveLayer(patch);
  };

  const handleLayerChange = (layer: TemplateLayer) => {
    onChange(updateActiveTemplateLayer(document, layer));
  };

  const insetHelper =
    insetEdge === 'flat'
      ? `Flat edges at ${activeLayer.sides} sides (inset ${flatInset.toFixed(2)}).`
      : insetEdge === 'outward'
        ? 'Greater than flat — edges bow outward.'
        : 'Less than flat — edges bow inward.';

  return (
    <SidebarPanelStack>
      <TemplateLayersPanel document={document} onChange={onChange} />

      <SidebarPanel title="Size">
        <DesignVariantFieldGroup
          primary={(
            <DesignRowNumberValue
              id="template-size"
              value={activeLayer.size}
              onValueChange={(size) => updateActiveLayer({ size: Math.max(8, size) })}
              inputProps={{ min: 8, max: 400, step: 1, 'aria-label': 'Size' }}
            />
          )}
        />
      </SidebarPanel>

      <SidebarPanel
        title="Sides"
        popover={(
          <SidebarPanelPopover title="Sides">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Vertex count for a circumcircle walk. Flat inset at this count is cos(π/sides) —{' '}
              {flatInset.toFixed(2)} for {activeLayer.sides} sides.
            </p>
          </SidebarPanelPopover>
        )}
      >
        <DesignVariantFieldGroup
          primary={(
            <DesignRowNumberValue
              id="template-sides"
              value={activeLayer.sides}
              onValueChange={handleSidesChange}
              inputProps={{ min: 3, max: 24, step: 1, 'aria-label': 'Sides' }}
            />
          )}
        />
      </SidebarPanel>

      <SidebarPanel
        title="Inset"
        popover={(
          <SidebarPanelPopover title="Inset">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Edge-midpoint radius ÷ circumradius, matching the old pppaaattt template. Inset{' '}
              {flatInset.toFixed(2)} creates flat edges at {activeLayer.sides} sides; greater bows
              out, less bows in.
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Size ÷ √3 converts to draw circumradius. Steps round to 0.01.
            </p>
          </SidebarPanelPopover>
        )}
      >
        <div className="space-y-2 px-2 pb-2">
          <DesignVariantFieldGroup
            primary={(
              <DesignRowNumberValue
                id="template-inset"
                value={roundTemplateInset(activeLayer.inset)}
                onValueChange={handleInsetChange}
                inputProps={{
                  min: 0.1,
                  max: 1,
                  step: 0.01,
                  'aria-label': 'Inset'
                }}
              />
            )}
          />
          <p className="text-[11px] leading-snug text-muted-foreground">{insetHelper}</p>
        </div>
      </SidebarPanel>

      <SidebarPanel title="Rotation">
        <DesignVariantFieldGroup
          primary={(
            <DesignRowNumberValue
              id="template-rotation"
              value={activeLayer.rotationDeg}
              onValueChange={(rotationDeg) => updateActiveLayer({ rotationDeg })}
              suffix="°"
              inputProps={{ min: -180, max: 180, step: 1, 'aria-label': 'Rotation degrees' }}
            />
          )}
        />
      </SidebarPanel>

      <TemplateStepsPanel
        layer={activeLayer}
        onLayerChange={handleLayerChange}
        circumcircleWalk={circumcircleWalk}
        highlightedStepIndex={highlightedStepIndex}
        onHighlightedStepIndexChange={onHighlightedStepIndexChange}
      />
    </SidebarPanelStack>
  );
}
