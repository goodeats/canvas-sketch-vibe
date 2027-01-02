import { resolveLayerFramePixels } from './frame.js';
import {
  createDefaultLayerOverrides,
  deriveLayerOverrides,
  stripNonOverriddenParams
} from './layer-overrides.js';
import { normalizeLayerSourceImagesOnLayer } from './source-images.js';
import type {
  LayerOverrides,
  SketchDesignRowsByGroup,
  SketchDocument,
  SketchDraft,
  SketchLayer,
  SketchParams,
  SketchType
} from './types.js';
import { mergeSketchParams } from './utils.js';

export { deriveLayerOverrides, resolveLayerParams } from './layer-overrides.js';

/** Top-level layer fields — always per-layer, not part of params override groups. */
export const LAYER_SCOPED_FIELDS = [
  'frameX',
  'frameY',
  'frameWidth',
  'frameHeight',
  'sourceImage',
  'sourceImages',
  'imageFit',
  'imageHideInOutput',
  'tone'
] as const satisfies readonly (keyof SketchLayer)[];

/** Stable id for the single layer on `/new` and type-reset drafts (SSR/client hydration). */
export const DEFAULT_NEW_SKETCH_LAYER_ID = 'layer-default-new-sketch';

/** Stable id when a legacy sketch has no layers array (matches resolveVisibleLayers). */
export const LEGACY_SKETCH_LAYER_ID = 'legacy-layer';

export function createLayerId(): string {
  return `layer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface CreateSketchLayerOptions {
  id?: string;
  params?: Partial<SketchParams>;
  overrides?: LayerOverrides;
  designRows?: SketchDesignRowsByGroup;
}

export function createSketchLayer(
  name: string,
  _type: SketchType,
  options: CreateSketchLayerOptions = {}
): SketchLayer {
  const overrides = options.overrides ?? createDefaultLayerOverrides(false);
  const params = stripNonOverriddenParams(options.params ?? {}, overrides);

  return {
    id: options.id ?? createLayerId(),
    name,
    visible: true,
    overrides,
    params,
    designRows: options.designRows
  };
}

function normalizeSketchLayer(type: SketchType, sketchParams: SketchParams, layer: SketchLayer): SketchLayer {
  const derived = deriveLayerOverrides(type, sketchParams, layer);

  return normalizeLayerSourceImagesOnLayer({
    ...layer,
    overrides: derived.overrides,
    params: derived.params
  });
}

/** Implicit full-frame defaults when layer omits frame percent fields. */
export function resolveLayerPlacementFrame(
  params: Pick<SketchParams, 'canvasWidth' | 'canvasHeight'>,
  layer: SketchLayer
) {
  return resolveLayerFramePixels(params, layer);
}

/** Ensure sketches always have at least one layer (legacy JSON uses params only). */
export function normalizeSketchLayers(
  type: SketchType,
  params: SketchParams,
  layers?: SketchLayer[],
  activeLayerId?: string
): Pick<SketchDraft, 'layers' | 'activeLayerId' | 'params'> {
  const masterParams = mergeSketchParams(type, params);

  if (layers && layers.length > 0) {
    const normalizedLayers = layers.map((layer) => normalizeSketchLayer(type, masterParams, layer));
    const activeLayer = normalizedLayers.find((layer) => layer.id === activeLayerId) ?? normalizedLayers[0];

    return {
      layers: normalizedLayers,
      activeLayerId: activeLayer.id,
      params: masterParams
    };
  }

  const layer = createSketchLayer('Layer 1', type, { id: LEGACY_SKETCH_LAYER_ID });
  return {
    layers: [layer],
    activeLayerId: layer.id,
    params: masterParams
  };
}

export function resolveVisibleLayers(
  sketch: Pick<SketchDocument, 'layers' | 'params' | 'type'>
): SketchLayer[] {
  const { layers } = sketch;

  if (layers && layers.length > 0) {
    return layers.filter((layer) => layer.visible);
  }

  return [
    {
      id: LEGACY_SKETCH_LAYER_ID,
      name: 'Layer 1',
      visible: true,
      overrides: createDefaultLayerOverrides(false),
      params: {}
    }
  ];
}

export function resolveActiveLayerIndex(draft: Pick<SketchDraft, 'layers' | 'activeLayerId'>): number {
  if (!draft.layers?.length) {
    return 0;
  }

  const index = draft.layers.findIndex((layer) => layer.id === draft.activeLayerId);
  return Math.max(index, 0);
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
  _canvasParams: Pick<SketchParams, 'canvasWidth' | 'canvasHeight'>
): SketchLayer[] {
  return layers;
}
