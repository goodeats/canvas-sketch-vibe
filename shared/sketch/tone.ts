/** First engine release that accepts `designs.tone`. */
export const TONE_MIN_ENGINE_VERSION = '2.3.0';

/** Amount snap target when a tone slider lands on zero. recipeV1 rejects amount 0. */
export const TONE_AMOUNT_STEP = 0.01;

export type ToneTarget = 'fill' | 'stroke';
export type ToneMode = 'shift' | 'proportional';
export type TonePreset = 'shadows' | 'highlights' | 'hue-range';
export type ToneChannel = 'luminance' | 'hsl-h' | 'hsl-s' | 'hsl-l' | 'oklch-l' | 'oklch-c' | 'oklch-h';

/** Draft fields may hold strings while a numeric input is mid-edit. */
export type ToneNumber = number | string;

export const TONE_PRESETS = [
  { value: 'shadows', label: 'Shadows' },
  { value: 'highlights', label: 'Highlights' },
  { value: 'hue-range', label: 'Hue range' }
] as const satisfies readonly { value: TonePreset; label: string }[];

export interface ToneChannelMatch<T extends ToneNumber = ToneNumber> {
  type: 'channel';
  channel: ToneChannel;
  min: T;
  max: T;
}

export interface ToneColorMatch<T extends ToneNumber = ToneNumber> {
  type: 'color';
  color: string;
  tolerance: T;
}

export type ToneMatch<T extends ToneNumber = ToneNumber> = ToneChannelMatch<T> | ToneColorMatch<T>;

/** recipeV1 `designs.tone.when` (engine 2.3.0). Extra condition fields are preserved as-is. */
export interface ToneCondition<T extends ToneNumber = ToneNumber> {
  match?: ToneMatch<T>;
  alpha?: unknown;
  invert?: boolean;
}

/** recipeV1 `designs.tone` / sketch `SketchLayer.tone`. */
export interface ToneValue<T extends ToneNumber = ToneNumber> {
  when: ToneCondition<T>;
  targets?: ToneTarget[];
  mode?: ToneMode;
  amount: T;
}

/** Persisted sketch layer tone (already validated numbers). */
export type SketchTone = ToneValue<number>;

export function toneMatchFor(
  preset: TonePreset,
  hue: { min: ToneNumber; max: ToneNumber } = { min: 200, max: 260 }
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
export function defaultTone(): SketchTone {
  return {
    when: { match: { type: 'channel', channel: 'luminance', min: 0, max: 0.4 } },
    targets: ['fill'],
    mode: 'shift',
    amount: -0.2
  };
}

/** Enable writes the default tone; disable removes the field entirely. */
export function setSketchLayerTone(layer: { tone?: SketchTone }, enabled: boolean): void {
  if (enabled) layer.tone = defaultTone();
  else delete layer.tone;
}

/** Which preset matches the current condition, or `custom` for imported conditions (e.g. color). */
export function tonePresetOf(tone: ToneValue<ToneNumber>): TonePreset | 'custom' {
  const match = tone.when.match;
  if (match?.type !== 'channel') return 'custom';
  if (match.channel === 'oklch-h') return 'hue-range';
  if (Number(match.min) === 0 && Number(match.max) === 0.4) return 'shadows';
  if (Number(match.min) === 0.6 && Number(match.max) === 1) return 'highlights';
  return 'custom';
}

/**
 * Swap the condition preset while keeping targets, mode, amount, hue bounds, and
 * any condition fields the UI does not edit (alpha, invert).
 */
export function setTonePresetOn<T extends ToneNumber>(tone: ToneValue<T>, preset: TonePreset): void {
  const current = tone.when.match;
  const hue =
    current?.type === 'channel' && current.channel === 'oklch-h'
      ? { min: current.min, max: current.max }
      : { min: 200, max: 260 };
  tone.when = { ...tone.when, match: toneMatchFor(preset, hue) as unknown as ToneMatch<T> };
}

export function setToneHueRangeOn<T extends ToneNumber>(
  tone: ToneValue<T>,
  part: 'min' | 'max',
  value: ToneNumber
): void {
  const match = tone.when.match;
  if (match?.type !== 'channel' || match.channel !== 'oklch-h') return;
  match[part] = value as T;
}

/** Keeps `targets` non-empty and unique; turning off the last target is a no-op. */
export function setToneTargetOn<T extends ToneNumber>(
  tone: ToneValue<T>,
  target: ToneTarget,
  enabled: boolean
): void {
  const current = tone.targets ?? ['fill'];
  if (enabled) {
    if (!current.includes(target)) tone.targets = [...current, target];
    return;
  }
  if (current.length <= 1) return;
  tone.targets = current.filter((item) => item !== target);
}

export function setToneModeOn<T extends ToneNumber>(tone: ToneValue<T>, mode: ToneMode): void {
  tone.mode = mode;
}

/** recipeV1 rejects amount 0, so a slider landing there snaps back toward its previous sign. */
export function snapToneAmount(value: number, previous: number): number {
  if (!Number.isFinite(value)) return previous;
  const clamped = Math.min(1, Math.max(-1, value));
  if (clamped !== 0) return clamped;
  return previous < 0 ? -TONE_AMOUNT_STEP : TONE_AMOUNT_STEP;
}

export function setToneAmountOn<T extends ToneNumber>(tone: ToneValue<T>, value: number): void {
  const previous = Number(tone.amount);
  tone.amount = snapToneAmount(value, Number.isFinite(previous) ? previous : -0.2) as T;
}
