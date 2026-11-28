import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH } from './constants.js';

/** App-layer canvas ratio. Recipe JSON has no aspect field; picking one writes width/height only. */
export interface AspectPreset {
  /** Ratio in `width:height` form. */
  value: string;
  label: string;
  width: number;
  height: number;
}

/**
 * Starting canvas ratios for new work. 9:16 is first because it is the default
 * (1080×1920, the same pair the sketch editor uses).
 */
export const ASPECT_PRESETS: readonly AspectPreset[] = [
  { value: '9:16', label: '9:16', width: DEFAULT_CANVAS_WIDTH, height: DEFAULT_CANVAS_HEIGHT },
  { value: '1:1', label: '1:1', width: DEFAULT_CANVAS_WIDTH, height: DEFAULT_CANVAS_WIDTH },
  { value: '4:5', label: '4:5', width: DEFAULT_CANVAS_WIDTH, height: 1350 },
  { value: '16:9', label: '16:9', width: 1920, height: 1080 }
];

export const DEFAULT_ASPECT_PRESET = ASPECT_PRESETS[0];

/** The preset whose exact pixel size matches, or null for a custom size. */
export function aspectPresetFor(width: number | string, height: number | string): AspectPreset | null {
  const pixelWidth = typeof width === 'number' ? width : Number(width);
  const pixelHeight = typeof height === 'number' ? height : Number(height);
  return (
    ASPECT_PRESETS.find((preset) => preset.width === pixelWidth && preset.height === pixelHeight) ?? null
  );
}
