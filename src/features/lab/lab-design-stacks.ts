/**
 * Lab helpers for engine 2.11.0 paint lists and 2.12.0 single-valued design lists.
 * CRUD lives here; frozen engines only resolve lists.
 */

import {
  DESIGN_LIST_LIMIT,
  engineSupportsDesignLists,
  engineSupportsPaintLists,
  topmostVisibleEntry
} from '@canvas-sketch-vibe/triangle-core';
import type { DesignsDraft, ImageDraft, LayerDraft, ToneDraft } from './lab-draft';
import { defaultTone, removeImage } from './lab-draft';
import { insertAt, moveAt, removeAt } from './lab-layers';

/** Matches triangle-core `PAINT_LIST_LIMIT` / `DESIGN_LIST_LIMIT` (both 8). */
const STACK_LIMIT = DESIGN_LIST_LIMIT;

export type PaintStackKind = 'fills' | 'strokes';
const SINGLE_STACK_KINDS = [
  'layouts',
  'sizes',
  'palettes',
  'rotates',
  'lines',
  'tones',
  'placements',
  'images'
] as const;
export type SingleStackKind = (typeof SINGLE_STACK_KINDS)[number];
export type DesignStackKind = PaintStackKind | SingleStackKind;
export type DesignStackMode = 'paint' | 'active';

export type StackEntry = Record<string, unknown> & {
  id?: string;
  label?: string;
  hidden?: boolean;
  opacity?: number;
};

type StackSpec = {
  listKey: DesignStackKind;
  mode: DesignStackMode;
  /** Singular field that stays required / mirrors the active entry. */
  singularKey: keyof DesignsDraft;
  required: boolean;
  optionalSingular: boolean;
};

const SPECS: Record<DesignStackKind, StackSpec> = {
  fills: { listKey: 'fills', mode: 'paint', singularKey: 'fill', required: false, optionalSingular: false },
  strokes: {
    listKey: 'strokes',
    mode: 'paint',
    singularKey: 'stroke',
    required: false,
    optionalSingular: true
  },
  layouts: {
    listKey: 'layouts',
    mode: 'active',
    singularKey: 'layout',
    required: true,
    optionalSingular: false
  },
  sizes: { listKey: 'sizes', mode: 'active', singularKey: 'size', required: true, optionalSingular: false },
  palettes: {
    listKey: 'palettes',
    mode: 'active',
    singularKey: 'palette',
    required: true,
    optionalSingular: false
  },
  rotates: {
    listKey: 'rotates',
    mode: 'active',
    singularKey: 'rotate',
    required: false,
    optionalSingular: true
  },
  lines: { listKey: 'lines', mode: 'active', singularKey: 'line', required: false, optionalSingular: true },
  tones: { listKey: 'tones', mode: 'active', singularKey: 'tone', required: false, optionalSingular: true },
  placements: {
    listKey: 'placements',
    mode: 'active',
    singularKey: 'placement',
    required: false,
    optionalSingular: true
  },
  images: {
    listKey: 'images',
    mode: 'active',
    singularKey: 'image',
    required: false,
    optionalSingular: true
  }
};

export function designStackSpec(kind: DesignStackKind): StackSpec {
  return SPECS[kind];
}

export function designStackMode(kind: DesignStackKind): DesignStackMode {
  return SPECS[kind].mode;
}

export function designStackLimit(_kind: DesignStackKind): number {
  return STACK_LIMIT;
}

export function engineSupportsDesignStack(kind: DesignStackKind, engineVersion: string): boolean {
  return SPECS[kind].mode === 'paint'
    ? engineSupportsPaintLists(engineVersion)
    : engineSupportsDesignLists(engineVersion);
}

export function getDesignStack(layer: LayerDraft, kind: DesignStackKind): StackEntry[] | undefined {
  const list = layer.designs[kind];
  return Array.isArray(list) ? (list as StackEntry[]) : undefined;
}

export function hasDesignStack(layer: LayerDraft, kind: DesignStackKind): boolean {
  return getDesignStack(layer, kind) !== undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasImageAttachment(layer: LayerDraft): boolean {
  const uri = layer.designs.image?.source?.uri;
  return typeof uri === 'string' && uri.length > 0;
}

/** Seed a stack entry from the singular field (or a blank default). Undefined when no valid image exists. */
export function singularAsStackEntry(layer: LayerDraft, kind: DesignStackKind): StackEntry | undefined {
  const designs = layer.designs;
  switch (kind) {
    case 'fills': {
      const fill = designs.fill;
      if (fill.basis === 'none') return { basis: 'palette-random' };
      return { ...fill };
    }
    case 'strokes': {
      const stroke = designs.stroke;
      if (!stroke || stroke.basis === 'none')
        return { basis: 'defined', color: designs.palette[0] ?? '#000000' };
      return { ...stroke };
    }
    case 'layouts':
      return { ...designs.layout };
    case 'sizes':
      return { ...designs.size };
    case 'palettes':
      return { colors: [...designs.palette] };
    case 'rotates':
      return designs.rotate ? { ...designs.rotate } : { basis: 'defined', value: 0 };
    case 'lines':
      return designs.line ? { ...designs.line } : { width: 1, format: 'pixel', basis: 'size' };
    case 'tones':
      return designs.tone ? { ...designs.tone } : { ...defaultTone() };
    case 'placements':
      return designs.placement && isRecord(designs.placement)
        ? { ...designs.placement }
        : {
            when: { match: { type: 'channel', channel: 'oklch-l', min: 0, max: 0.35 } },
            action: 'skip'
          };
    case 'images': {
      if (!hasImageAttachment(layer)) return undefined;
      const image: ImageDraft = structuredClone(designs.image as ImageDraft);
      return { ...image };
    }
  }
}

function stripStackMeta(entry: StackEntry): Record<string, unknown> {
  const { id: _id, label: _label, hidden: _hidden, ...rest } = entry;
  return rest;
}

function stripPaintMeta(entry: StackEntry): Record<string, unknown> {
  const { id: _id, label: _label, hidden: _hidden, opacity: _opacity, ...rest } = entry;
  return rest;
}

/** Write the topmost visible (or paint-neutral singular) after a list mutation. */
export function syncSingularFromStack(layer: LayerDraft, kind: DesignStackKind) {
  const list = getDesignStack(layer, kind);
  const spec = SPECS[kind];
  if (!list || list.length === 0) return;

  if (spec.mode === 'paint') {
    if (kind === 'fills') layer.designs.fill = { basis: 'none' };
    else layer.designs.stroke = { basis: 'none' };
    return;
  }

  const active = topmostVisibleEntry(list);
  if (active === undefined) return;

  if (kind === 'palettes') {
    const colors = Array.isArray(active.colors) ? (active.colors as string[]) : ['#000000'];
    layer.designs.palette = [...colors];
    return;
  }

  const value = stripStackMeta(active);
  if (kind === 'layouts') layer.designs.layout = value as DesignsDraft['layout'];
  else if (kind === 'sizes') layer.designs.size = value as DesignsDraft['size'];
  else if (kind === 'rotates') layer.designs.rotate = value as DesignsDraft['rotate'];
  else if (kind === 'lines') layer.designs.line = value as DesignsDraft['line'];
  else if (kind === 'tones') layer.designs.tone = value as unknown as ToneDraft;
  else if (kind === 'placements') layer.designs.placement = value;
  else if (kind === 'images') layer.designs.image = value as unknown as ImageDraft;
}

function mintId(list: StackEntry[], kind: DesignStackKind): string {
  const used = new Set(list.map((entry) => entry.id).filter((id): id is string => typeof id === 'string'));
  let index = list.length + 1;
  let candidate = `${kind.slice(0, -1)}-${index}`;
  while (used.has(candidate)) {
    index += 1;
    candidate = `${kind.slice(0, -1)}-${index}`;
  }
  return candidate;
}

function ensureEntryIds(list: StackEntry[], kind: DesignStackKind) {
  const anyId = list.some((entry) => typeof entry.id === 'string' && entry.id.length > 0);
  if (!anyId) return;
  for (const entry of list) {
    if (typeof entry.id !== 'string' || entry.id.length === 0) entry.id = mintId(list, kind);
  }
}

/** Promote the singular field into a one-entry list when the user starts stacking. */
export function ensureDesignStack(layer: LayerDraft, kind: DesignStackKind): StackEntry[] {
  const existing = getDesignStack(layer, kind);
  if (existing) return existing;

  const entry = singularAsStackEntry(layer, kind);
  if (!entry) return [];
  entry.id = mintId([], kind);
  const list = [entry];
  layer.designs[kind] = list as never;
  syncSingularFromStack(layer, kind);
  return list;
}

export function addDesignStackEntry(
  layer: LayerDraft,
  kind: DesignStackKind,
  options?: { duplicateIndex?: number }
): number {
  const list = ensureDesignStack(layer, kind);
  const limit = designStackLimit(kind);
  if (list.length === 0) return -1;
  if (list.length >= limit) return list.length - 1;

  const sourceIndex =
    options?.duplicateIndex ??
    (() => {
      const top = topmostVisibleEntry(list);
      if (top === undefined) return list.length - 1;
      return list.indexOf(top);
    })();
  const source =
    list[Math.max(0, Math.min(sourceIndex, list.length - 1))] ?? singularAsStackEntry(layer, kind);
  if (!source) return -1;
  const copy = structuredClone(source) as StackEntry;
  delete copy.hidden;
  ensureEntryIds(list, kind);
  if (list.some((entry) => typeof entry.id === 'string')) {
    copy.id = mintId(list, kind);
  } else {
    delete copy.id;
  }
  if (typeof copy.label === 'string') copy.label = `${copy.label} copy`;
  list.push(copy);
  layer.designs[kind] = list as never;
  syncSingularFromStack(layer, kind);
  return list.length - 1;
}

export function removeDesignStackEntry(layer: LayerDraft, kind: DesignStackKind, index: number): boolean {
  const list = getDesignStack(layer, kind);
  if (!list || index < 0 || index >= list.length) return false;
  if (list.length <= 1) {
    const spec = SPECS[kind];
    if (spec.required || !spec.optionalSingular) return false;
    delete layer.designs[kind];
    if (kind === 'strokes') delete layer.designs.stroke;
    else if (kind === 'rotates') delete layer.designs.rotate;
    else if (kind === 'lines') delete layer.designs.line;
    else if (kind === 'tones') delete layer.designs.tone;
    else if (kind === 'placements') delete layer.designs.placement;
    else if (kind === 'images') removeImage(layer);
    return true;
  }

  const next = removeAt(list, index);
  layer.designs[kind] = next as never;
  syncSingularFromStack(layer, kind);
  return true;
}

export function moveDesignStackEntry(
  layer: LayerDraft,
  kind: DesignStackKind,
  from: number,
  to: number
): boolean {
  const list = getDesignStack(layer, kind);
  if (!list) return false;
  const next = moveAt(list, from, to);
  if (next === list) return false;
  layer.designs[kind] = next as never;
  syncSingularFromStack(layer, kind);
  return true;
}

export function toggleDesignStackHidden(layer: LayerDraft, kind: DesignStackKind, index: number): boolean {
  const list = getDesignStack(layer, kind);
  if (!list?.[index]) return false;
  const entry = list[index];
  const nextHidden = entry.hidden !== true;
  if (nextHidden) {
    const visibleCount = list.filter((item) => item.hidden !== true).length;
    if (SPECS[kind].required && visibleCount <= 1 && entry.hidden !== true) {
      return false;
    }
  }
  entry.hidden = nextHidden ? true : undefined;
  if (entry.hidden !== true) delete entry.hidden;
  layer.designs[kind] = [...list] as never;
  syncSingularFromStack(layer, kind);
  return true;
}

export function setDesignStackLabel(layer: LayerDraft, kind: DesignStackKind, index: number, label: string) {
  const list = getDesignStack(layer, kind);
  const entry = list?.[index];
  if (!entry) return;
  if (label.trim() === '') delete entry.label;
  else entry.label = label.trim().slice(0, 64);
  layer.designs[kind] = [...list] as never;
}

/** Active index for the canvas: topmost visible for single-valued; undefined for paint mode. */
export function activeDesignStackIndex(layer: LayerDraft, kind: DesignStackKind): number | null {
  const list = getDesignStack(layer, kind);
  if (!list) return null;
  if (SPECS[kind].mode === 'paint') return null;
  for (let index = list.length - 1; index >= 0; index -= 1) {
    if (list[index]?.hidden !== true) return index;
  }
  return null;
}

/**
 * Build a transient layer view so existing singular field editors can edit one
 * stack entry. Paint lists expose the selected paint as `fill` / `stroke`.
 */
export function layerViewForStackEntry(layer: LayerDraft, kind: DesignStackKind, index: number): LayerDraft {
  const list = getDesignStack(layer, kind);
  const entry = list?.[index];
  if (!entry) return layer;
  const view = structuredClone(layer);
  if (kind === 'fills') {
    view.designs.fill = stripPaintMeta(entry) as DesignsDraft['fill'];
  } else if (kind === 'strokes') {
    view.designs.stroke = stripPaintMeta(entry) as DesignsDraft['stroke'];
  } else if (kind === 'layouts') {
    view.designs.layout = stripStackMeta(entry) as DesignsDraft['layout'];
  } else if (kind === 'sizes') {
    view.designs.size = stripStackMeta(entry) as DesignsDraft['size'];
  } else if (kind === 'palettes') {
    const colors = Array.isArray(entry.colors) ? (entry.colors as string[]) : ['#000000'];
    view.designs.palette = [...colors];
  } else if (kind === 'rotates') {
    view.designs.rotate = stripStackMeta(entry) as DesignsDraft['rotate'];
  } else if (kind === 'lines') {
    view.designs.line = stripStackMeta(entry) as DesignsDraft['line'];
  } else if (kind === 'tones') {
    view.designs.tone = stripStackMeta(entry) as unknown as ToneDraft;
  } else if (kind === 'placements') {
    view.designs.placement = stripStackMeta(entry);
  } else if (kind === 'images') {
    view.designs.image = stripStackMeta(entry) as unknown as ImageDraft;
  }
  return view;
}

/**
 * After a singular field editor mutates a view layer, write the relevant
 * singular back into the stack entry and sync the real layer.
 */
export function commitStackEntryFromView(
  layer: LayerDraft,
  kind: DesignStackKind,
  index: number,
  view: LayerDraft
) {
  const list = ensureDesignStack(layer, kind);
  const previous = list[index];
  if (!previous) return;

  let nextEntry: StackEntry;
  if (kind === 'fills') {
    nextEntry = {
      ...view.designs.fill,
      id: previous.id,
      label: previous.label,
      hidden: previous.hidden,
      opacity: previous.opacity
    };
  } else if (kind === 'strokes') {
    nextEntry = {
      ...(view.designs.stroke ?? { basis: 'none' }),
      id: previous.id,
      label: previous.label,
      hidden: previous.hidden,
      opacity: previous.opacity
    };
  } else if (kind === 'layouts') {
    nextEntry = { ...view.designs.layout, id: previous.id, label: previous.label, hidden: previous.hidden };
  } else if (kind === 'sizes') {
    nextEntry = { ...view.designs.size, id: previous.id, label: previous.label, hidden: previous.hidden };
  } else if (kind === 'palettes') {
    nextEntry = {
      colors: [...view.designs.palette],
      id: previous.id,
      label: previous.label,
      hidden: previous.hidden
    };
  } else if (kind === 'rotates') {
    nextEntry = {
      ...(view.designs.rotate ?? { basis: 'defined', value: 0 }),
      id: previous.id,
      label: previous.label,
      hidden: previous.hidden
    };
  } else if (kind === 'lines') {
    nextEntry = {
      ...(view.designs.line ?? { width: 1, format: 'pixel', basis: 'size' }),
      id: previous.id,
      label: previous.label,
      hidden: previous.hidden
    };
  } else if (kind === 'tones') {
    nextEntry = {
      ...(view.designs.tone ?? defaultTone()),
      id: previous.id,
      label: previous.label,
      hidden: previous.hidden
    };
  } else if (kind === 'placements') {
    nextEntry = {
      ...(isRecord(view.designs.placement)
        ? view.designs.placement
        : (singularAsStackEntry(layer, kind) ?? {})),
      id: previous.id,
      label: previous.label,
      hidden: previous.hidden
    };
  } else {
    const nextImage = view.designs.image;
    if (!nextImage || typeof nextImage.source?.uri !== 'string' || nextImage.source.uri.length === 0) {
      removeDesignStackEntry(layer, 'images', index);
      return;
    }
    nextEntry = {
      ...nextImage,
      id: previous.id,
      label: previous.label,
      hidden: previous.hidden
    };
  }

  if (nextEntry.hidden !== true) delete nextEntry.hidden;
  list[index] = nextEntry;
  layer.designs[kind] = [...list] as never;
  // Keep other singulars from the view that field editors may have touched (e.g. tessellate rotate).
  if (kind === 'layouts' && view.designs.rotate) layer.designs.rotate = view.designs.rotate;
  syncSingularFromStack(layer, kind);
}

export function setPaintOpacity(layer: LayerDraft, kind: PaintStackKind, index: number, opacity: number) {
  const list = getDesignStack(layer, kind);
  const entry = list?.[index];
  if (!entry) return;
  if (!Number.isFinite(opacity) || opacity >= 1) delete entry.opacity;
  else entry.opacity = Math.max(0, Math.min(1, opacity));
  layer.designs[kind] = [...list] as never;
}

function singularPresent(layer: LayerDraft, kind: DesignStackKind): boolean {
  // Stroke / rotate / line keep a virtual row so the inspector matches the old
  // always-on controls. Image / tone / placement stay empty until enabled.
  if (kind === 'strokes' || kind === 'rotates' || kind === 'lines') return true;
  const spec = SPECS[kind];
  if (!spec.optionalSingular) return true;
  return layer.designs[spec.singularKey] !== undefined;
}

/** Display rows: real list, or a virtual singular row when the singular field is present. */
export function designStackRows(layer: LayerDraft, kind: DesignStackKind): StackEntry[] {
  const list = getDesignStack(layer, kind);
  if (list) return list;
  if (!singularPresent(layer, kind)) return [];
  const entry = singularAsStackEntry(layer, kind);
  return entry ? [entry] : [];
}

export function designStackIsEmpty(layer: LayerDraft, kind: DesignStackKind): boolean {
  return designStackRows(layer, kind).length === 0;
}

export function canRemoveDesignStackEntry(layer: LayerDraft, kind: DesignStackKind): boolean {
  const list = getDesignStack(layer, kind);
  if (!list) return false;
  if (list.length > 1) return true;
  return SPECS[kind].optionalSingular && !SPECS[kind].required;
}

export function canHideDesignStackEntry(layer: LayerDraft, kind: DesignStackKind, index: number): boolean {
  const list = getDesignStack(layer, kind);
  const entry = list?.[index];
  if (!entry) return false;
  if (entry.hidden === true) return true;
  if (!SPECS[kind].required) return true;
  return list.filter((item) => item.hidden !== true).length > 1;
}

/** Deep-clone stacks on a duplicated layer are already handled by structuredClone; this asserts. */
export function layerStackSnapshot(layer: LayerDraft): Partial<Record<DesignStackKind, StackEntry[]>> {
  const snapshot: Partial<Record<DesignStackKind, StackEntry[]>> = {};
  for (const kind of Object.keys(SPECS) as DesignStackKind[]) {
    const list = getDesignStack(layer, kind);
    if (list) snapshot[kind] = structuredClone(list);
  }
  return snapshot;
}

export function insertDesignStackAt(
  layer: LayerDraft,
  kind: DesignStackKind,
  index: number,
  entry: StackEntry
) {
  const list = ensureDesignStack(layer, kind);
  layer.designs[kind] = insertAt(list, index, entry) as never;
  syncSingularFromStack(layer, kind);
}
