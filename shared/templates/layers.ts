import type {
  LegacyTemplateDocument,
  TemplateDocument,
  TemplateLayer,
  TemplateLayerDrawParams,
  TemplateLayerShape
} from './types.js';

let templateLayerCounter = 0;

export function createTemplateLayerId(): string {
  templateLayerCounter += 1;
  return `template-layer-${Date.now()}-${templateLayerCounter}-${Math.random().toString(36).slice(2, 7)}`;
}

export function cloneTemplateLayerShape(shape: TemplateLayerShape): TemplateLayerShape {
  return {
    kind: shape.kind,
    size: shape.size,
    inset: shape.inset,
    sides: shape.sides,
    rotationDeg: shape.rotationDeg,
    steps: shape.steps.map((step) => ({ ...step }))
  };
}

export function createTemplateLayer(
  name: string,
  shape: TemplateLayerShape,
  id = createTemplateLayerId()
): TemplateLayer {
  const cloned = cloneTemplateLayerShape(shape);

  return {
    id,
    name,
    visible: true,
    ...cloned
  };
}

export function templateLayerDrawParams(layer: TemplateLayerDrawParams): TemplateLayerDrawParams {
  return {
    size: layer.size,
    inset: layer.inset,
    rotationDeg: layer.rotationDeg,
    steps: layer.steps
  };
}

export function isLegacyTemplateDocument(value: unknown): value is LegacyTemplateDocument {
  if (!value || typeof value !== 'object') {
    return false;
  }

  return 'steps' in value && Array.isArray((value as LegacyTemplateDocument).steps) && !('layers' in value);
}

export function normalizeTemplateDocument(value: unknown): TemplateDocument {
  if (!value || typeof value !== 'object') {
    return createDefaultTemplateDocument();
  }

  const candidate = value as Partial<TemplateDocument>;

  if (Array.isArray(candidate.layers) && candidate.layers.length > 0) {
    const layers = candidate.layers.map((layer) => ({
      ...layer,
      steps: layer.steps.map((step) => ({ ...step }))
    }));
    const activeLayerId = layers.some((layer) => layer.id === candidate.activeLayerId)
      ? candidate.activeLayerId!
      : layers[0]!.id;

    return { layers, activeLayerId };
  }

  if (isLegacyTemplateDocument(value)) {
    const layer = createTemplateLayer('Layer 1', value);
    return { layers: [layer], activeLayerId: layer.id };
  }

  return createDefaultTemplateDocument();
}

export function createDefaultTemplateDocument(): TemplateDocument {
  const layer = createTemplateLayer('Layer 1', {
    kind: 'triangle',
    size: 120,
    inset: 0.5,
    sides: 3,
    rotationDeg: 0,
    steps: []
  });
  return { layers: [layer], activeLayerId: layer.id };
}

export function getActiveTemplateLayer(document: TemplateDocument): TemplateLayer | undefined {
  return document.layers.find((layer) => layer.id === document.activeLayerId) ?? document.layers[0];
}

export function getVisibleTemplateLayers(document: TemplateDocument): TemplateLayer[] {
  return document.layers.filter((layer) => layer.visible);
}

export function updateTemplateLayer(
  document: TemplateDocument,
  layerId: string,
  patch: Partial<TemplateLayer>
): TemplateDocument {
  return {
    ...document,
    layers: document.layers.map((layer) =>
      layer.id === layerId ? { ...layer, ...patch, id: layer.id } : layer
    )
  };
}

export function updateActiveTemplateLayer(
  document: TemplateDocument,
  patch: Partial<TemplateLayer>
): TemplateDocument {
  const active = getActiveTemplateLayer(document);
  if (!active) {
    return document;
  }

  return updateTemplateLayer(document, active.id, patch);
}

export function setActiveTemplateLayer(document: TemplateDocument, layerId: string): TemplateDocument {
  if (!document.layers.some((layer) => layer.id === layerId)) {
    return document;
  }

  return { ...document, activeLayerId: layerId };
}

export function reorderTemplateLayers(
  layers: TemplateLayer[],
  fromIndex: number,
  direction: -1 | 1
): TemplateLayer[] {
  const toIndex = fromIndex + direction;
  if (toIndex < 0 || toIndex >= layers.length) {
    return layers;
  }

  const next = [...layers];
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}

export function addTemplateLayer(
  document: TemplateDocument,
  name?: string,
  shape?: TemplateLayerShape
): TemplateDocument {
  const active = getActiveTemplateLayer(document);
  const baseShape =
    shape ??
    (active
      ? cloneTemplateLayerShape(active)
      : {
          kind: 'triangle' as const,
          size: 120,
          inset: 0.5,
          sides: 3,
          rotationDeg: 0,
          steps: []
        });
  const layer = createTemplateLayer(name ?? `Layer ${document.layers.length + 1}`, baseShape);

  return {
    layers: [...document.layers, layer],
    activeLayerId: layer.id
  };
}

export function removeTemplateLayer(document: TemplateDocument, layerId: string): TemplateDocument {
  if (document.layers.length <= 1) {
    return document;
  }

  const layers = document.layers.filter((layer) => layer.id !== layerId);

  if (layers.length === 0) {
    return document;
  }

  const activeLayerId = layers.some((layer) => layer.id === document.activeLayerId)
    ? document.activeLayerId
    : layers[0]!.id;

  return { layers, activeLayerId };
}

export function scaleTemplateDocumentLayers(
  document: TemplateDocument,
  targetSize: number,
  referenceLayerIndex = 0
): TemplateDocument {
  const reference = document.layers[referenceLayerIndex];
  if (!reference || reference.size === 0) {
    return document;
  }

  const scale = targetSize / reference.size;

  return {
    ...document,
    layers: document.layers.map((layer) => ({
      ...layer,
      size: layer.size * scale,
      ...(layer.fieldRows?.size
        ? {
            fieldRows: {
              ...layer.fieldRows,
              size: layer.fieldRows.size.map((entry) => ({ ...entry, value: entry.value * scale }))
            }
          }
        : {}),
      steps: layer.steps.map((step) => ({ ...step }))
    }))
  };
}
