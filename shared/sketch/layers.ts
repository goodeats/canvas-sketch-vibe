import { mergeSketchParams } from './utils.js';
import type { SketchDocument, SketchDraft, SketchLayer, SketchParams, SketchType } from './types.js';

export function createLayerId(): string {
  return `layer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createSketchLayer(
  name: string,
  type: SketchType,
  params?: Partial<SketchParams>
): SketchLayer {
  return {
    id: createLayerId(),
    name,
    visible: true,
    params: mergeSketchParams(type, params)
  };
}

/** Ensure sketches always have at least one layer (legacy JSON uses params only). */
export function normalizeSketchLayers(
  type: SketchType,
  params: SketchParams,
  layers?: SketchLayer[],
  activeLayerId?: string
): Pick<SketchDraft, 'layers' | 'activeLayerId' | 'params'> {
  if (layers && layers.length > 0) {
    const normalizedLayers = layers.map((layer) => ({
      ...layer,
      params: mergeSketchParams(type, { ...params, ...layer.params })
    }));
    const activeLayer =
      normalizedLayers.find((layer) => layer.id === activeLayerId) ?? normalizedLayers[0];

    return {
      layers: normalizedLayers,
      activeLayerId: activeLayer.id,
      params: activeLayer.params
    };
  }

  const layer = createSketchLayer('Layer 1', type, params);
  return {
    layers: [layer],
    activeLayerId: layer.id,
    params: layer.params
  };
}

export function resolveVisibleLayers(sketch: Pick<SketchDocument, 'layers' | 'params' | 'type'>): SketchLayer[] {
  const { layers, params, type } = sketch;

  if (layers && layers.length > 0) {
    return layers.filter((layer) => layer.visible);
  }

  return [
    {
      id: 'legacy-layer',
      name: 'Layer 1',
      visible: true,
      params: mergeSketchParams(type, params)
    }
  ];
}

export function resolveActiveLayerIndex(draft: Pick<SketchDraft, 'layers' | 'activeLayerId'>): number {
  if (!draft.layers?.length) {
    return 0;
  }

  const index = draft.layers.findIndex((layer) => layer.id === draft.activeLayerId);
  return index >= 0 ? index : 0;
}

export function reorderSketchLayers(
  layers: SketchLayer[],
  fromIndex: number,
  direction: 'up' | 'down'
): SketchLayer[] {
  const toIndex = direction === 'up' ? fromIndex - 1 : fromIndex + 1;
  if (fromIndex < 0 || fromIndex >= layers.length || toIndex < 0 || toIndex >= layers.length) {
    return layers;
  }

  const next = [...layers];
  [next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
  return next;
}

export function syncSharedCanvasParams(
  layers: SketchLayer[],
  canvasParams: Pick<SketchParams, 'canvasWidth' | 'canvasHeight'>
): SketchLayer[] {
  return layers.map((layer) => ({
    ...layer,
    params: {
      ...layer.params,
      ...canvasParams
    }
  }));
}
