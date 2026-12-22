/**
 * Physical print sizes for export only. The stored recipe canvas, scene, and frozen
 * engines never change; these numbers describe how an existing scene is placed on paper.
 */

export const PRINT_DPI_DEFAULT = 300;
export const PRINT_DPI_MIN = 72;
export const PRINT_DPI_MAX = 1200;

/** Standard trim bleed each side (0.125 in / 3.175 mm). */
export const PRINT_BLEED_INCHES = 0.125;

/** Crop marks sit in the margin outside the trim; the mark itself is this long. */
export const PRINT_CROP_MARK_INCHES = 0.125;

/**
 * Same ceiling as a recipe canvas (`schema-v1`). The web export's generic `width`
 * cap (EXPORT_WIDTH_MAX) stays 4096; physical print exports may use the canvas max.
 */
export const PRINT_MAX_DIMENSION = 20_000;

/**
 * Soft ceiling for in-process PNG rasterization (~1 GB Fly RAM). SVG print export
 * is uncapped aside from PRINT_MAX_DIMENSION. 24×36 @ 300 DPI is ~78 MP and stays
 * under this; a higher DPI or bleed that exceeds it fails with a clear message.
 */
export const PRINT_PNG_MAX_PIXELS = 80_000_000;

export type PrintPresetUnit = 'in' | 'mm';
export type PrintOrientation = 'portrait' | 'landscape';

export interface PrintPreset {
  id: PrintPresetId;
  label: string;
  width: number;
  height: number;
  units: PrintPresetUnit;
}

export type PrintPresetId =
  | '8x10'
  | '11x14'
  | '12x18'
  | '16x20'
  | '18x24'
  | '24x36'
  | 'mug-11oz'
  | 'iphone-case'
  | 'sticker-5x5'
  | 'a4'
  | 'a3';

/**
 * Physical presets, paper first then Printful product sizes.
 * Mug / case / sticker inches are exact 300 DPI masters (2700×1100, 1800×3200, 1500×1500).
 */
export const PRINT_PRESETS: readonly PrintPreset[] = [
  { id: '8x10', label: '8 × 10 in', width: 8, height: 10, units: 'in' },
  { id: '11x14', label: '11 × 14 in', width: 11, height: 14, units: 'in' },
  { id: '12x18', label: '12 × 18 in', width: 12, height: 18, units: 'in' },
  { id: '16x20', label: '16 × 20 in', width: 16, height: 20, units: 'in' },
  { id: '18x24', label: '18 × 24 in', width: 18, height: 24, units: 'in' },
  { id: '24x36', label: '24 × 36 in', width: 24, height: 36, units: 'in' },
  {
    id: 'mug-11oz',
    label: '11 oz mug wrap · 9 × 3.67 in',
    width: 9,
    height: 11 / 3,
    units: 'in'
  },
  {
    id: 'iphone-case',
    label: 'iPhone case · 6 × 10.67 in',
    width: 6,
    height: 32 / 3,
    units: 'in'
  },
  { id: 'sticker-5x5', label: '5 × 5 in sticker', width: 5, height: 5, units: 'in' },
  { id: 'a4', label: 'A4 · 210 × 297 mm', width: 210, height: 297, units: 'mm' },
  { id: 'a3', label: 'A3 · 297 × 420 mm', width: 297, height: 420, units: 'mm' }
];

export const PRINT_PRESET_IDS = PRINT_PRESETS.map((preset) => preset.id);

export class PrintSizeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PrintSizeError';
  }
}

export interface PrintSizeOptions {
  /** Pixels per inch. Default 300 (print). */
  dpi?: number;
  /** Extend the background 0.125 in past trim on every side. */
  bleed?: boolean;
  /** Draw crop marks in the margin outside trim. */
  cropMarks?: boolean;
  /** Maximum outer width or height in pixels. Defaults to PRINT_MAX_DIMENSION. */
  maxDimension?: number;
  /** Units for a custom width × height that does not name its own. Defaults to `in`. */
  units?: PrintPresetUnit;
  /** Swap the trim width and height for landscape. Defaults to portrait. */
  orientation?: PrintOrientation;
}

/** A custom or preset print size before DPI/bleed are applied. */
export interface PrintSizeSpec {
  preset?: PrintPreset | PrintPresetId | string;
  width?: number;
  height?: number;
  units?: PrintPresetUnit;
  orientation?: PrintOrientation;
}

/**
 * Preset id/object, `[width, height]`, a numeric size string (`8.5x11`, `210x297mm`),
 * or a spec object mixing a preset/custom size with units and orientation.
 */
export type PrintSizeInput = PrintPreset | PrintPresetId | string | readonly [number, number] | PrintSizeSpec;

export interface PrintSize {
  /** Source preset, or null for a custom width × height. */
  preset: PrintPreset | null;
  /** Stable file-name id: preset id, or `custom-<width>x<height><units>`. */
  id: string;
  label: string;
  orientation: PrintOrientation;
  dpi: number;
  bleed: boolean;
  cropMarks: boolean;
  units: PrintPresetUnit;
  /** Trim (paper) size in inches. */
  trimWidthIn: number;
  trimHeightIn: number;
  /** Background/mark margin outside trim, in inches. */
  marginIn: number;
  /** Output size in inches, including the margin. */
  widthIn: number;
  heightIn: number;
  /** Trim size in output pixels. */
  trimWidthPx: number;
  trimHeightPx: number;
  /** Margin in output pixels (same on every side). */
  marginPx: number;
  /** Outer output size in pixels. */
  widthPx: number;
  heightPx: number;
  /** Real-number physical width/height in the size's units. */
  physicalWidth: number;
  physicalHeight: number;
  /** SVG `width` / `height` attribute values, e.g. "18in" or "216.35mm". */
  width: string;
  height: string;
}

export function findPrintPreset(id: string): PrintPreset | undefined {
  const normalized = normalizePresetId(id);
  return PRINT_PRESETS.find((preset) => preset.id === normalized);
}

function normalizePresetId(id: string): string {
  return id.trim().toLowerCase().replace(/[×*]/g, 'x').replace(/\s+/g, '');
}

function inchesOf(value: number, units: PrintPresetUnit): number {
  return units === 'mm' ? value / 25.4 : value;
}

function formatNumber(value: number, decimals = 4): string {
  return String(Number(value.toFixed(decimals)));
}

function normalizeUnits(units: string): PrintPresetUnit {
  const normalized = units.trim().toLowerCase();
  if (normalized === 'in' || normalized === 'inch' || normalized === 'inches') return 'in';
  if (normalized === 'mm' || normalized === 'millimetre' || normalized === 'millimeter') return 'mm';
  throw new PrintSizeError(`units must be "in" or "mm".`);
}

function normalizeOrientation(orientation: string): PrintOrientation {
  const normalized = orientation.trim().toLowerCase();
  if (normalized === 'portrait' || normalized === 'landscape') return normalized;
  throw new PrintSizeError(`orientation must be "portrait" or "landscape".`);
}

function assertDimension(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new PrintSizeError(`${name} must be a positive number.`);
  }
  return value;
}

function isPrintPreset(value: unknown): value is PrintPreset {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Partial<PrintPreset>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.label === 'string' &&
    typeof candidate.width === 'number' &&
    typeof candidate.height === 'number' &&
    (candidate.units === 'in' || candidate.units === 'mm')
  );
}

const CUSTOM_SIZE_PATTERN = /^(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(in|mm)?$/i;

interface SizeSource {
  preset: PrintPreset | null;
  width: number;
  height: number;
  units: PrintPresetUnit;
  orientation: PrintOrientation;
}

function customSource(
  width: unknown,
  height: unknown,
  units: PrintPresetUnit,
  orientation: PrintOrientation
): SizeSource {
  return {
    preset: null,
    width: assertDimension(width, 'width'),
    height: assertDimension(height, 'height'),
    units,
    orientation
  };
}

function sourceFromString(value: string, options: PrintSizeOptions): SizeSource {
  const unitsOption = options.units ? normalizeUnits(options.units) : undefined;
  const preset = findPrintPreset(value);
  if (preset) {
    return {
      preset,
      width: preset.width,
      height: preset.height,
      units: preset.units,
      orientation: options.orientation ? normalizeOrientation(options.orientation) : 'portrait'
    };
  }

  const match = CUSTOM_SIZE_PATTERN.exec(value.trim());
  if (match) {
    const units = match[3] ? normalizeUnits(match[3]) : (unitsOption ?? 'in');
    return customSource(
      Number(match[1]),
      Number(match[2]),
      units,
      options.orientation ? normalizeOrientation(options.orientation) : 'portrait'
    );
  }

  throw new PrintSizeError(
    `unknown print size "${value}" (expected a preset id such as ${PRINT_PRESET_IDS.join(', ')} or a custom size like 8.5x11 or 210x297mm)`
  );
}

function sourceFromSpec(spec: PrintSizeSpec, options: PrintSizeOptions): SizeSource {
  const orientationOption = options.orientation ?? spec.orientation;
  const orientation = orientationOption ? normalizeOrientation(orientationOption) : 'portrait';
  const unitsOption = options.units ?? spec.units;
  const units = unitsOption ? normalizeUnits(unitsOption) : 'in';

  if (spec.preset !== undefined) {
    const base =
      typeof spec.preset === 'string'
        ? sourceFromString(spec.preset, { units, orientation: orientation })
        : isPrintPreset(spec.preset)
          ? sourceFromString(spec.preset.id, { orientation })
          : undefined;
    if (!base) {
      throw new PrintSizeError(`unknown print size "${String(spec.preset)}"`);
    }
    // A preset keeps its own units; a custom preset string may fall back to the spec units.
    return { ...base, orientation };
  }

  if (spec.width !== undefined || spec.height !== undefined) {
    return customSource(spec.width, spec.height, units, orientation);
  }

  throw new PrintSizeError(
    'print size needs a preset id or a custom width and height (for example 8.5x11 or 210x297mm).'
  );
}

function sourceOf(input: PrintSizeInput, options: PrintSizeOptions): SizeSource {
  if (typeof input === 'string') return sourceFromString(input, options);
  if (Array.isArray(input)) {
    return customSource(
      input[0],
      input[1],
      options.units ? normalizeUnits(options.units) : 'in',
      options.orientation ? normalizeOrientation(options.orientation) : 'portrait'
    );
  }
  if (isPrintPreset(input)) {
    return sourceFromString(input.id, options);
  }
  if (typeof input === 'object' && input !== null) {
    return sourceFromSpec(input as PrintSizeSpec, options);
  }
  throw new PrintSizeError(`unknown print size "${String(input)}"`);
}

/** Resolve a preset or custom size to output pixels and real-unit dimensions. */
export function resolvePrintSize(input: PrintSizeInput, options: PrintSizeOptions = {}): PrintSize {
  const source = sourceOf(input, options);
  const orientation = source.orientation;

  const dpi = options.dpi ?? PRINT_DPI_DEFAULT;
  if (!Number.isInteger(dpi) || dpi < PRINT_DPI_MIN || dpi > PRINT_DPI_MAX) {
    throw new PrintSizeError(`dpi must be an integer from ${PRINT_DPI_MIN} to ${PRINT_DPI_MAX}.`);
  }

  const bleed = options.bleed === true;
  const cropMarks = options.cropMarks === true;
  const marginIn = Math.max(bleed ? PRINT_BLEED_INCHES : 0, cropMarks ? PRINT_CROP_MARK_INCHES : 0);

  const portraitWidth = source.width;
  const portraitHeight = source.height;
  const trimWidth = orientation === 'landscape' ? portraitHeight : portraitWidth;
  const trimHeight = orientation === 'landscape' ? portraitWidth : portraitHeight;

  const trimWidthIn = inchesOf(trimWidth, source.units);
  const trimHeightIn = inchesOf(trimHeight, source.units);
  const widthIn = trimWidthIn + marginIn * 2;
  const heightIn = trimHeightIn + marginIn * 2;

  const trimWidthPx = Math.round(trimWidthIn * dpi);
  const trimHeightPx = Math.round(trimHeightIn * dpi);
  const marginPx = Math.round(marginIn * dpi);
  const widthPx = Math.round(widthIn * dpi);
  const heightPx = Math.round(heightIn * dpi);

  const maxDimension = options.maxDimension ?? PRINT_MAX_DIMENSION;
  const label = source.preset
    ? orientation === 'landscape'
      ? `${source.preset.label} (landscape)`
      : source.preset.label
    : `${formatNumber(trimWidth)} × ${formatNumber(trimHeight)} ${source.units}`;
  if (widthPx > maxDimension || heightPx > maxDimension) {
    const bleedNote =
      marginIn > 0 ? ` (${formatNumber(widthIn)} × ${formatNumber(heightIn)} in with margin)` : '';
    throw new PrintSizeError(
      `${label} at ${dpi} DPI needs ${widthPx} × ${heightPx} px${bleedNote}; the print export cap is ${maxDimension} px per side. Lower the DPI or choose a smaller print size.`
    );
  }

  const physicalWidth = source.units === 'in' ? widthIn : widthIn * 25.4;
  const physicalHeight = source.units === 'in' ? heightIn : heightIn * 25.4;

  return {
    preset: source.preset,
    id: source.preset?.id ?? `custom-${formatNumber(trimWidth)}x${formatNumber(trimHeight)}${source.units}`,
    label,
    orientation,
    dpi,
    bleed,
    cropMarks,
    units: source.units,
    trimWidthIn,
    trimHeightIn,
    marginIn,
    widthIn,
    heightIn,
    trimWidthPx,
    trimHeightPx,
    marginPx,
    widthPx,
    heightPx,
    physicalWidth,
    physicalHeight,
    width: `${formatNumber(physicalWidth, 2)}${source.units}`,
    height: `${formatNumber(physicalHeight, 2)}${source.units}`
  };
}
