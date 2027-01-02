import { expandDesigns, preserveSource } from '../../../packages/triangle-core/src/recipe/shared-designs';
/** Working recipe JSON. Numbers may be strings while a field is mid-edit so Zod can point at it. */

import { parseRecipe, RecipeError, recipeV1 } from '@canvas-sketch-vibe/triangle-core';
import {
  isSupportedPhotoFile,
  PHOTO_UPLOAD_MAX_BYTES,
  PHOTO_UPLOAD_MAX_MB,
  RECIPE_PNG_MAX_BYTES,
  unsupportedPhotoMessage
} from '@shared/photo';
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
import { z } from 'zod';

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
  designs?: Partial<DesignsDraft>;
  layers: LayerDraft[];
}

export function hasLabImage(recipe: RecipeDraft): boolean {
  return !!(
    recipe.designs?.image ||
    recipe.designs?.images ||
    recipe.layers.some((layer) => layer?.designs?.image || layer?.designs?.images)
  );
}

/** The server's renderer validates embedded PNG data. The browser checks the rest of the draft. */
export function parseLabDraft(recipe: RecipeDraft) {
  if (!hasLabImage(recipe)) return parseRecipe(recipe);
  const input = { ...recipe };
  let expanded;
  try {
    expanded = expandDesigns(input);
  } catch (error) {
    if (error instanceof z.ZodError) throw new RecipeError(z.prettifyError(error), error.issues);
    throw error;
  }
  const result = recipeV1.safeParse(expanded);
  if (!result.success) throw new RecipeError(z.prettifyError(result.error), result.error.issues);
  if (expanded !== input) preserveSource(result.data, input);
  return result.data;
}

/** recipeV1 `layers[].frame`: the layout rectangle. Numbers may be strings while mid-edit. */
export type FrameFormat = 'percent' | 'pixel';

export interface FrameDraft {
  x: number | string;
  y: number | string;
  width: number | string;
  height: number | string;
  format: FrameFormat;
}

export type FrameMode = 'full' | 'custom';

export interface LayerDraft {
  name?: string;
  opacity?: number | string;
  blend?: 'normal' | 'multiply' | 'screen';
  frame?: FrameDraft;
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
export const MAX_IMAGE_DECODED_BYTES = RECIPE_PNG_MAX_BYTES;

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
  /**
   * Engine 2.11.0 paint lists and engine 2.12.0 single-valued design lists.
   * Lab has no editor for these yet; the draft keeps them so a preset
   * round-trips through preview and save.
   */
  fills?: Array<Record<string, unknown>>;
  strokes?: Array<Record<string, unknown>>;
  layouts?: Array<Record<string, unknown>>;
  sizes?: Array<Record<string, unknown>>;
  palettes?: Array<Record<string, unknown>>;
  rotates?: Array<Record<string, unknown>>;
  lines?: Array<Record<string, unknown>>;
  tones?: Array<Record<string, unknown>>;
  placements?: Array<Record<string, unknown>>;
  images?: Array<Record<string, unknown>>;
  line?: {
    width: number | string | { min: number | string; max: number | string };
    format?: 'percent' | 'pixel';
    basis?: 'size' | 'canvas-width' | 'canvas-height';
  };
  rotate?: {
    basis: string;
    value?: unknown;
    min?: number | string;
    max?: number | string;
    values?: Array<number | string>;
  };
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

/** recipeV1 frame defaults: the full canvas at (0, 0), in percent. */
export function blankFrame(): FrameDraft {
  return { x: 0, y: 0, width: 100, height: 100, format: 'percent' };
}

/** "Full canvas" omits `frame`; "Custom" keeps an existing rectangle or writes the defaults. */
export function frameMode(layer: LayerDraft): FrameMode {
  return layer.frame ? 'custom' : 'full';
}

/** The frame as edited, with the schema defaults filled in for a partial imported rectangle. */
export function frameDraft(layer: LayerDraft): FrameDraft | null {
  return layer.frame ? { ...blankFrame(), ...layer.frame } : null;
}

export function setFrameMode(layer: LayerDraft, mode: FrameMode) {
  if (mode === 'full') delete layer.frame;
  else layer.frame = frameDraft(layer) ?? blankFrame();
}

export function setFrameNumber(
  layer: LayerDraft,
  field: 'x' | 'y' | 'width' | 'height',
  value: number | string
) {
  if (layer.frame) layer.frame[field] = value;
}

export function setFrameFormat(layer: LayerDraft, format: FrameFormat) {
  if (layer.frame) layer.frame.format = format;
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
 * stacked image/tone/placement lists, and a `pixel` fill or stroke (which recipeV1
 * rejects without an image). Also clears pixel paints inside fill/stroke stacks.
 */
export function removeImage(layer: LayerDraft) {
  delete layer.designs.image;
  delete layer.designs.images;
  delete layer.designs.tone;
  delete layer.designs.tones;
  delete layer.designs.placement;
  delete layer.designs.placements;
  if (layer.designs.fill.basis === 'pixel') layer.designs.fill = { basis: 'palette-random' };
  if (layer.designs.stroke?.basis === 'pixel') layer.designs.stroke = { basis: 'palette-random' };
  if (Array.isArray(layer.designs.fills)) {
    layer.designs.fills = layer.designs.fills.map((paint) =>
      paint && typeof paint === 'object' && (paint as { basis?: string }).basis === 'pixel'
        ? { ...paint, basis: 'palette-random' }
        : paint
    );
  }
  if (Array.isArray(layer.designs.strokes)) {
    layer.designs.strokes = layer.designs.strokes.map((paint) =>
      paint && typeof paint === 'object' && (paint as { basis?: string }).basis === 'pixel'
        ? { ...paint, basis: 'palette-random' }
        : paint
    );
  }
}

/**
 * Pre-check before the shared normalize pipeline. Oversized photos are allowed —
 * conversion downscales them to the recipe PNG cap. Rejects unsupported types and
 * uploads above the raw phone-photo budget.
 */
export function pngFileError(file: { type: string; name: string; size: number }): string | null {
  if (!isSupportedPhotoFile(file)) return unsupportedPhotoMessage();
  if (file.size > PHOTO_UPLOAD_MAX_BYTES) {
    return `Photo must be ${PHOTO_UPLOAD_MAX_MB}MB or smaller before conversion.`;
  }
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

/**
 * Lab save parent tip (PAT-508). A renamed copy of an opened roll starts a new
 * thread: omit parenting when the saved name differs from the opened piece name.
 */
export function parentRollIdForLabSave(options: {
  sourceKind: string | undefined;
  sourceName: string | undefined;
  savedName: string;
  parentRollId: string | null;
}): string | null {
  const saved = options.savedName.trim();
  const origin = options.sourceName?.trim() ?? '';
  if (options.sourceKind === 'roll' && origin !== '' && saved !== origin) {
    return null;
  }
  return options.parentRollId;
}

export type RecipeJsonResult = { ok: true; draft: RecipeDraft } | { ok: false; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The grouped controls read these objects directly; other schema errors can still flow to Zod. */
function isEditableLayerDraft(value: unknown): value is LayerDraft {
  if (!isRecord(value) || !isRecord(value.designs)) return false;
  const designs = value.designs;
  return (
    isRecord(designs.layout) &&
    isRecord(designs.size) &&
    Array.isArray(designs.palette) &&
    isRecord(designs.fill)
  );
}

/** Parse the Recipe JSON pane. Invalid JSON or a shape `asDraft` rejects leaves the recipe alone. */
export function parseRecipeJson(text: string): RecipeJsonResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (caught) {
    return { ok: false, message: caught instanceof Error ? caught.message : 'Invalid JSON.' };
  }
  try {
    const draft = asDraft(value);
    if (
      draft.designs ||
      draft.layers.some((layer) =>
        Object.values(layer?.designs ?? {}).some((v) => isRecord(v) && '$ref' in v)
      )
    )
      parseLabDraft(draft);
    else if (!draft.layers.every(isEditableLayerDraft)) {
      return {
        ok: false,
        message: 'Each layer needs designs with layout, size, palette, and fill.'
      };
    }
    return { ok: true, draft };
  } catch (caught) {
    return { ok: false, message: caught instanceof Error ? caught.message : 'Invalid recipe.' };
  }
}
