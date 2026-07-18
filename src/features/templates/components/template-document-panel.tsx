import type { TemplateDocument, TemplateLayer } from '@shared/templates';
import {
  clampTemplateInset,
  describeInsetEdge,
  detectBezierShape,
  detectCircumcircleWalk,
  getActiveTemplateLayer,
  polygonFlatInset,
  rebuildCircumcircleWalkSteps,
  retargetCircumcircleSides,
  roundTemplateInset,
  updateActiveTemplateLayer,
  updateTemplateFieldEntry
} from '@shared/templates';
import {
  DesignRowNumberValue,
  DesignRowPopover,
  SidebarNumberField,
  SidebarPanelStack
} from '@/components/sidebar';
import { TemplateFieldListPanel } from './template-field-list-panel';
import { TemplateLayersPanel } from './template-layers-panel';
import { TemplateStepsPanel } from './template-steps-panel';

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
  const bezierShape = detectBezierShape(activeLayer);
  const showCircumcircleFields = circumcircleWalk !== null && bezierShape === null;

  const commitActiveLayer = (layer: TemplateLayer) => {
    onChange(updateActiveTemplateLayer(document, layer));
  };

  const handleLayerChange = (layer: TemplateLayer) => {
    commitActiveLayer(layer);
  };

  const handleSizeLayerChange = (layer: TemplateLayer) => {
    commitActiveLayer({ ...layer, size: Math.max(8, layer.size) });
  };

  const handleSidesLayerChange = (layer: TemplateLayer) => {
    const nextSides = Math.max(3, Math.min(24, Math.round(layer.sides)));

    if (circumcircleWalk?.kind === 'polygon') {
      onChange(
        updateActiveTemplateLayer(document, retargetCircumcircleSides(layer, nextSides))
      );
      return;
    }

    commitActiveLayer({ ...layer, sides: nextSides });
  };

  const handleInsetLayerChange = (layer: TemplateLayer) => {
    const nextInset = clampTemplateInset(layer.inset);
    const patch: TemplateLayer = { ...layer, inset: nextInset };

    if (circumcircleWalk?.kind === 'star') {
      patch.steps = rebuildCircumcircleWalkSteps(patch, circumcircleWalk);
    }

    commitActiveLayer(patch);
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

      <TemplateFieldListPanel
        title="Size"
        field="size"
        layer={activeLayer}
        onLayerChange={handleSizeLayerChange}
        renderPrimary={(entry, onValueChange) => (
          <DesignRowNumberValue
            id={`template-size-${entry.id}`}
            value={entry.value}
            onValueChange={onValueChange}
            inputProps={{ min: 8, max: 400, step: 1, 'aria-label': 'Size' }}
          />
        )}
        renderPopover={(entry, index) => (
          <DesignRowPopover title={`Size ${index + 1}`}>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Layer size in pixels. For circumcircle walks, draw radius = size ÷ √3.
            </p>
            <SidebarNumberField
              id={`template-size-pop-${entry.id}`}
              label="Size"
              value={entry.value}
              onValueChange={(value) =>
                handleSizeLayerChange(
                  updateTemplateFieldEntry(activeLayer, 'size', entry.id, { value: Math.max(8, value) })
                )
              }
              inputProps={{ min: 8, max: 400, step: 1 }}
            />
          </DesignRowPopover>
        )}
      />

      {showCircumcircleFields ? (
        <TemplateFieldListPanel
          title="Sides"
          field="sides"
          layer={activeLayer}
          onLayerChange={handleSidesLayerChange}
          renderPrimary={(entry, onValueChange) => (
            <DesignRowNumberValue
              id={`template-sides-${entry.id}`}
              value={entry.value}
              onValueChange={(value) => onValueChange(Math.max(3, Math.min(24, Math.round(value))))}
              inputProps={{ min: 3, max: 24, step: 1, 'aria-label': 'Sides' }}
            />
          )}
          renderPopover={(entry, index) => (
            <DesignRowPopover title={`Sides ${index + 1}`}>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Vertex count for a circumcircle walk. Flat inset at this count is cos(π/sides) —{' '}
                {flatInset.toFixed(2)} for {activeLayer.sides} sides.
              </p>
              <SidebarNumberField
                id={`template-sides-pop-${entry.id}`}
                label="Sides"
                value={entry.value}
                onValueChange={(value) =>
                  handleSidesLayerChange(
                    updateTemplateFieldEntry(activeLayer, 'sides', entry.id, {
                      value: Math.max(3, Math.min(24, Math.round(value)))
                    })
                  )
                }
                inputProps={{ min: 3, max: 24, step: 1 }}
              />
            </DesignRowPopover>
          )}
        />
      ) : null}

      {showCircumcircleFields ? (
        <TemplateFieldListPanel
          title="Inset"
          field="inset"
          layer={activeLayer}
          onLayerChange={handleInsetLayerChange}
          footer={(
            <p className="px-0.5 text-[11px] leading-snug text-muted-foreground">{insetHelper}</p>
          )}
          renderPrimary={(entry, onValueChange) => (
            <DesignRowNumberValue
              id={`template-inset-${entry.id}`}
              value={roundTemplateInset(entry.value)}
              onValueChange={(value) => onValueChange(roundTemplateInset(value))}
              inputProps={{ min: 0.1, max: 1, step: 0.01, 'aria-label': 'Inset' }}
            />
          )}
          renderPopover={(entry, index) => (
            <DesignRowPopover title={`Inset ${index + 1}`}>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Edge-midpoint radius ÷ circumradius. Inset {flatInset.toFixed(2)} creates flat edges at{' '}
                {activeLayer.sides} sides; greater bows out, less bows in.
              </p>
              <SidebarNumberField
                id={`template-inset-pop-${entry.id}`}
                label="Inset"
                value={roundTemplateInset(entry.value)}
                onValueChange={(value) =>
                  handleInsetLayerChange(
                    updateTemplateFieldEntry(activeLayer, 'inset', entry.id, {
                      value: roundTemplateInset(value)
                    })
                  )
                }
                inputProps={{ min: 0.1, max: 1, step: 0.01 }}
              />
            </DesignRowPopover>
          )}
        />
      ) : null}

      <TemplateFieldListPanel
        title="Rotation"
        field="rotationDeg"
        layer={activeLayer}
        onLayerChange={handleLayerChange}
        addLabel="Add rotation variant"
        renderPrimary={(entry, onValueChange) => (
          <DesignRowNumberValue
            id={`template-rotation-${entry.id}`}
            value={entry.value}
            onValueChange={onValueChange}
            suffix="°"
            inputProps={{ min: -180, max: 180, step: 1, 'aria-label': 'Rotation degrees' }}
          />
        )}
        renderPopover={(entry, index) => (
          <DesignRowPopover title={`Rotation ${index + 1}`}>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Applied before draw steps run. Positive values rotate counter-clockwise.
            </p>
            <SidebarNumberField
              id={`template-rotation-pop-${entry.id}`}
              label="Degrees"
              value={entry.value}
              onValueChange={(value) =>
                handleLayerChange(
                  updateTemplateFieldEntry(activeLayer, 'rotationDeg', entry.id, { value })
                )
              }
              inputProps={{ min: -180, max: 180, step: 1 }}
            />
          </DesignRowPopover>
        )}
      />

      <TemplateStepsPanel
        layer={activeLayer}
        onLayerChange={handleLayerChange}
        circumcircleWalk={circumcircleWalk}
        bezierShape={bezierShape}
        highlightedStepIndex={highlightedStepIndex}
        onHighlightedStepIndexChange={onHighlightedStepIndexChange}
      />
    </SidebarPanelStack>
  );
}
