/** Working recipe JSON. Numbers may be strings while a field is mid-edit so Zod can point at it. */

import { RELEASED_ENGINE_VERSIONS } from '@canvas-sketch-vibe/triangle-core';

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

/** recipeV1 `designs.image`: an embedded PNG data URI plus how it maps over the canvas. */
export type ImageFit = 'cover' | 'contain' | 'fill';

export interface ImageDraft {
  source: { type: 'data-uri'; uri: string };
  fit?: ImageFit;
}

/** Decoded PNG byte cap enforced by recipeV1 (engine 2.3.0+). */
export const MAX_IMAGE_DECODED_BYTES = 512 * 1024;

/** First engine release that accepts `designs.tone`. */
export const TONE_MIN_ENGINE_VERSION = '2.3.0';

/** Amount snap target when a tone slider lands on zero. recipeV1 rejects amount 0. */
export const TONE_AMOUNT_STEP = 0.01;

export type ToneTarget = 'fill' | 'stroke';
export type ToneMode = 'shift' | 'proportional';
export type TonePreset = 'shadows' | 'highlights' | 'hue-range';

export const TONE_PRESETS = [
  { value: 'shadows', label: 'Shadows' },
  { value: 'highlights', label: 'Highlights' },
  { value: 'hue-range', label: 'Hue range' }
] as const satisfies readonly { value: TonePreset; label: string }[];

export interface ToneChannelMatch {
  type: 'channel';
  channel: 'luminance' | 'oklch-h';
  min: number | string;
  max: number | string;
}

export interface ToneColorMatch {
  type: 'color';
  color: string;
  tolerance: number | string;
}

export type ToneMatch = ToneChannelMatch | ToneColorMatch;

/** recipeV1 `designs.tone` (engine 2.3.0). Extra condition fields are preserved as-is. */
export interface ToneDraft {
  when: { match?: ToneMatch; alpha?: unknown; invert?: boolean };
  targets?: ToneTarget[];
  mode?: ToneMode;
  amount: number | string;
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

/** True when the pinned engine is 2.3.0 or later in `RELEASED_ENGINE_VERSIONS`. */
export function engineSupportsTone(engineVersion: string): boolean {
  const versions: readonly string[] = RELEASED_ENGINE_VERSIONS;
  const first = versions.indexOf(TONE_MIN_ENGINE_VERSION);
  return first >= 0 && versions.indexOf(engineVersion) >= first;
}

export function toneMatchFor(
  preset: TonePreset,
  hue: { min: number | string; max: number | string } = { min: 200, max: 260 }
): ToneChannelMatch {
  if (preset === 'shadows') {
    return { type: 'channel', channel: 'luminance', min: 0, max: 0.4 };
  }
  if (preset === 'highlights') {
    return { type: 'channel', channel: 'luminance', min: 0.6, max: 1 };
  }
  return { type: 'channel', channel: 'oklch-h', min: hue.min, max: hue.max };
}

/** Default written when the Tone toggle turns on: shadows + fill + shift −0.2. */
export function defaultTone(): ToneDraft {
  return { when: { match: toneMatchFor('shadows') }, targets: ['fill'], mode: 'shift', amount: -0.2 };
}

export function setTone(layer: LayerDraft, enabled: boolean) {
  if (enabled) layer.designs.tone = defaultTone();
  else delete layer.designs.tone;
}

/** Which preset matches the current condition, or `custom` for imported conditions (e.g. color). */
export function tonePresetOf(tone: ToneDraft): TonePreset | 'custom' {
  const match = tone.when.match;
  if (match?.type !== 'channel') return 'custom';
  if (match.channel === 'oklch-h') return 'hue-range';
  if (Number(match.min) === 0 && Number(match.max) === 0.4) return 'shadows';
  if (Number(match.min) === 0.6 && Number(match.max) === 1) return 'highlights';
  return 'custom';
}

/**
 * Swap the condition preset while keeping targets, mode, amount, hue bounds, and
 * any condition fields Lab does not edit (alpha, invert).
 */
export function setTonePreset(layer: LayerDraft, preset: TonePreset) {
  const tone = layer.designs.tone;
  if (!tone) return;
  const current = tone.when.match;
  const hue =
    current?.type === 'channel' && current.channel === 'oklch-h'
      ? { min: current.min, max: current.max }
      : { min: 200, max: 260 };
  tone.when = { ...tone.when, match: toneMatchFor(preset, hue) };
}

export function setToneHueRange(layer: LayerDraft, part: 'min' | 'max', value: number | string) {
  const match = layer.designs.tone?.when.match;
  if (match?.type !== 'channel' || match.channel !== 'oklch-h') return;
  match[part] = value;
}

/** Keeps `targets` non-empty and unique; turning off the last target is a no-op. */
export function setToneTarget(layer: LayerDraft, target: ToneTarget, enabled: boolean) {
  const tone = layer.designs.tone;
  if (!tone) return;
  const current = tone.targets ?? ['fill'];
  if (enabled) {
    if (!current.includes(target)) tone.targets = [...current, target];
    return;
  }
  if (current.length <= 1) return;
  tone.targets = current.filter((item) => item !== target);
}

export function setToneMode(layer: LayerDraft, mode: ToneMode) {
  if (layer.designs.tone) layer.designs.tone.mode = mode;
}

/** recipeV1 rejects amount 0, so a slider landing there snaps back toward its previous sign. */
export function snapToneAmount(value: number, previous: number): number {
  if (!Number.isFinite(value)) return previous;
  const clamped = Math.min(1, Math.max(-1, value));
  if (clamped !== 0) return clamped;
  return previous < 0 ? -TONE_AMOUNT_STEP : TONE_AMOUNT_STEP;
}

export function setToneAmount(layer: LayerDraft, value: number) {
  const tone = layer.designs.tone;
  if (!tone) return;
  const previous = Number(tone.amount);
  tone.amount = snapToneAmount(value, Number.isFinite(previous) ? previous : -0.2);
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
