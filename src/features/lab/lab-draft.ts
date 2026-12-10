/** Working recipe JSON. Numbers may be strings while a field is mid-edit so Zod can point at it. */

import {
  DEFAULT_CANVAS_HEIGHT,
  DEFAULT_CANVAS_WIDTH,
  defaultTone,
  setToneAmountOn,
  setToneHueRangeOn,
  setToneModeOn,
  setTonePresetOn,
  setToneTargetOn,
  snapToneAmount,
  TONE_AMOUNT_STEP,
  TONE_MIN_ENGINE_VERSION,
  TONE_PRESETS,
  type ToneMode,
  type ToneNumber,
  type TonePreset,
  type ToneTarget,
  type ToneValue,
  toneMatchFor,
  tonePresetOf
} from '@shared/sketch';

export type {
  ToneChannel,
  ToneChannelMatch,
  ToneColorMatch,
  ToneCondition,
  ToneMatch,
  ToneMode,
  ToneNumber,
  TonePreset,
  ToneTarget,
  ToneValue
} from '@shared/sketch';
export { engineSupportsTone } from '../tone/tone-engine';
export {
  defaultTone,
  setToneAmountOn,
  setToneHueRangeOn,
  setToneModeOn,
  setTonePresetOn,
  setToneTargetOn,
  snapToneAmount,
  TONE_AMOUNT_STEP,
  TONE_MIN_ENGINE_VERSION,
  TONE_PRESETS,
  toneMatchFor,
  tonePresetOf
};

/** recipeV1 `designs.tone` draft. Numbers may be strings while a field is mid-edit. */
export type ToneDraft = ToneValue<ToneNumber>;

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
  /** Optional content transform (engine 2.10.0). */
  transform?: { rotate?: number | string };
  designs: DesignsDraft;
}

/** recipeV1 `designs.image`: an embedded PNG data URI plus how it maps over the canvas. */
export type ImageFit = 'cover' | 'contain' | 'fill';

export interface ImageDraft {
  source: { type: 'data-uri'; uri: string };
  fit?: ImageFit;
}

/** Decoded PNG byte cap enforced by recipeV1 (engine 2.3.0+). */
export const MAX_IMAGE_DECODED_BYTES = 512 * 1024;

export interface DesignsDraft {
  template?: { shape: 'triangle' };
  layout:
    | { style: 'random'; count: number | string }
    | { style: 'grid'; rows: number | string; columns: number | string }
    | {
        style: 'tessellate';
        columns: number | string;
        /** Lattice angle in degrees or compass (engine 2.9.0). */
        angle?: number | string;
      };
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
  image?: ImageDraft;
  placement?: unknown;
  tone?: ToneDraft;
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

/** Lab's starting document when no roll, recipe, or preset is chosen: 9:16 iPhone portrait. */
export function blankRecipe(): RecipeDraft {
  return {
    schemaVersion: 1,
    canvas: {
      width: DEFAULT_CANVAS_WIDTH,
      height: DEFAULT_CANVAS_HEIGHT,
      background: '#ffffff'
    },
    layers: [blankLayer()]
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

export function setImage(layer: LayerDraft, uri: string, fit: ImageFit = 'cover') {
  layer.designs.image = { source: { type: 'data-uri', uri }, fit };
}

export function setImageFit(layer: LayerDraft, fit: ImageFit) {
  if (layer.designs.image) layer.designs.image.fit = fit;
}

export function setTone(layer: LayerDraft, enabled: boolean) {
  if (enabled) layer.designs.tone = defaultTone();
  else delete layer.designs.tone;
}

/** Layer-scoped wrappers over the shared tone helpers (Lab keeps editing `designs.tone`). */
export function setTonePreset(layer: LayerDraft, preset: TonePreset) {
  const tone = layer.designs.tone;
  if (tone) setTonePresetOn(tone, preset);
}

export function setToneHueRange(layer: LayerDraft, part: 'min' | 'max', value: ToneNumber) {
  const tone = layer.designs.tone;
  if (tone) setToneHueRangeOn(tone, part, value);
}

/** Keeps `targets` non-empty and unique; turning off the last target is a no-op. */
export function setToneTarget(layer: LayerDraft, target: ToneTarget, enabled: boolean) {
  const tone = layer.designs.tone;
  if (tone) setToneTargetOn(tone, target, enabled);
}

export function setToneMode(layer: LayerDraft, mode: ToneMode) {
  const tone = layer.designs.tone;
  if (tone) setToneModeOn(tone, mode);
}

export function setToneAmount(layer: LayerDraft, value: number) {
  const tone = layer.designs.tone;
  if (tone) setToneAmountOn(tone, value);
}

/**
 * Remove `designs.image` and everything that would dangle without it: tone, placement,
 * and a `pixel` fill or stroke (which recipeV1 rejects without an image).
 */
export function removeImage(layer: LayerDraft) {
  delete layer.designs.image;
  delete layer.designs.tone;
  delete layer.designs.placement;
  if (layer.designs.fill.basis === 'pixel') layer.designs.fill = { basis: 'palette-random' };
  if (layer.designs.stroke?.basis === 'pixel') layer.designs.stroke = { basis: 'palette-random' };
}

/** Null when the file is a PNG within the decoded cap, otherwise a short UI message. */
export function pngFileError(file: { type: string; name: string; size: number }): string | null {
  const isPng = file.type === 'image/png' || (file.type === '' && file.name.toLowerCase().endsWith('.png'));
  if (!isPng) return 'Only PNG images are supported.';
  if (file.size > MAX_IMAGE_DECODED_BYTES) return 'PNG must be 512 KiB or smaller when decoded.';
  return null;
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
