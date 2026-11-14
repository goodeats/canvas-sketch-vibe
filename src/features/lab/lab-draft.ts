/** Working recipe JSON. Numbers may be strings while a field is mid-edit so Zod can point at it. */

export interface RecipeDraft {
  schemaVersion: 1;
  name?: string;
  description?: string;
  canvas: { width: number | string; height: number | string; background: string };
  layers: LayerDraft[];
}

export interface LayerDraft {
  name?: string;
  opacity?: number | string;
  blend?: 'normal' | 'multiply' | 'screen';
  frame?: unknown;
  designs: DesignsDraft;
}

export interface DesignsDraft {
  template?: { shape: 'triangle' };
  layout:
    | { style: 'random'; count: number | string }
    | { style: 'grid'; rows: number | string; columns: number | string }
    | { style: 'tessellate'; columns: number | string };
  size: {
    min: number | string;
    max: number | string;
    format?: 'percent' | 'pixel';
    basis?: 'canvas-width' | 'canvas-height';
  };
  palette: string[];
  fill: { basis: string; color?: string; from?: string; to?: string; colors?: string[] };
  stroke?: { basis: string; color?: string; from?: string; to?: string };
  line?: {
    width: number | string | { min: number | string; max: number | string };
    format?: 'percent' | 'pixel';
    basis?: 'size' | 'canvas-width' | 'canvas-height';
  };
  rotate?: { basis: string; value?: unknown };
  image?: unknown;
}

export function asDraft(recipe: unknown): RecipeDraft {
  if (typeof recipe !== 'object' || recipe === null) throw new Error('Recipe is not an object');
  const draft = structuredClone(recipe) as RecipeDraft;
  if (!draft.canvas || !Array.isArray(draft.layers) || draft.layers.length === 0) {
    throw new Error('Recipe is missing canvas or layers');
  }
  return draft;
}

export function editRecipe(recipe: RecipeDraft, edit: (draft: RecipeDraft) => void): RecipeDraft {
  const next = structuredClone(recipe);
  edit(next);
  return next;
}

export function blankLayer(): LayerDraft {
  return {
    designs: {
      layout: { style: 'random', count: 12 },
      size: { min: 4, max: 12 },
      palette: ['#111827', '#f8fafc'],
      fill: { basis: 'palette-random' }
    }
  };
}

function paletteEnds(layer: LayerDraft): [string, string] {
  const first = layer.designs.palette[0] ?? '#000000';
  const second = layer.designs.palette[1] ?? '#ffffff';
  return [first, second];
}

export function setLayoutStyle(layer: LayerDraft, style: 'random' | 'grid' | 'tessellate') {
  if (style === 'random') layer.designs.layout = { style, count: 24 };
  else if (style === 'grid') layer.designs.layout = { style, rows: 4, columns: 4 };
  else {
    layer.designs.layout = { style, columns: 4 };
    const rotate = layer.designs.rotate;
    const fixed = rotate === undefined || (rotate.basis === 'defined' && rotate.value === 0);
    if (!fixed) layer.designs.rotate = { basis: 'defined', value: 0 };
  }
}

export function setFillBasis(layer: LayerDraft, basis: string) {
  const [first, second] = paletteEnds(layer);
  if (basis === 'defined') layer.designs.fill = { basis, color: first };
  else if (basis === 'range') layer.designs.fill = { basis, from: first, to: second };
  else if (basis === 'match-stroke') layer.designs.fill = { basis, colors: [first] };
  else if (basis === 'pixel') return;
  else layer.designs.fill = { basis };
}

export function setStrokeBasis(layer: LayerDraft, basis: string) {
  const [first, second] = paletteEnds(layer);
  if (basis === 'none') {
    layer.designs.stroke = { basis: 'none' };
    return;
  }
  if (basis === 'defined') layer.designs.stroke = { basis, color: first };
  else if (basis === 'range') layer.designs.stroke = { basis, from: first, to: second };
  else layer.designs.stroke = { basis };
}

export function setLineMode(layer: LayerDraft, mode: 'fixed' | 'range') {
  const width = layer.designs.line?.width ?? 1;
  const format = layer.designs.line?.format ?? 'pixel';
  const basis = layer.designs.line?.basis ?? 'size';
  const fixed = typeof width === 'object' ? width.min : width;
  layer.designs.line =
    mode === 'fixed' ? { width: fixed, format, basis } : { width: { min: fixed, max: fixed }, format, basis };
}

export function parseNumeric(raw: string): number | string {
  if (raw.trim() === '') return '';
  const value = Number(raw);
  return Number.isFinite(value) ? value : raw;
}
