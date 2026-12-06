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

export type PrintPresetUnit = 'in' | 'mm';

export interface PrintPreset {
  id: PrintPresetId;
  label: string;
  width: number;
  height: number;
  units: PrintPresetUnit;
}

export type PrintPresetId = '8x10' | '11x14' | '12x18' | '16x20' | '18x24' | 'a4' | 'a3';

/** Portrait presets, in the order the roll export UI lists them. */
export const PRINT_PRESETS: readonly PrintPreset[] = [
  { id: '8x10', label: '8 × 10 in', width: 8, height: 10, units: 'in' },
  { id: '11x14', label: '11 × 14 in', width: 11, height: 14, units: 'in' },
  { id: '12x18', label: '12 × 18 in', width: 12, height: 18, units: 'in' },
  { id: '16x20', label: '16 × 20 in', width: 16, height: 20, units: 'in' },
  { id: '18x24', label: '18 × 24 in', width: 18, height: 24, units: 'in' },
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
}

export interface PrintSize {
  preset: PrintPreset;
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
  /** Real-number physical width/height in the preset's units. */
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

/** Resolve a preset id (or preset object) to output pixels and real-unit dimensions. */
export function resolvePrintSize(
  preset: PrintPreset | PrintPresetId | string,
  options: PrintSizeOptions = {}
): PrintSize {
  const resolved = typeof preset === 'string' ? findPrintPreset(preset) : preset;
  if (!resolved) {
    throw new PrintSizeError(
      `unknown print size "${String(preset)}" (expected ${PRINT_PRESET_IDS.join(', ')})`
    );
  }

  const dpi = options.dpi ?? PRINT_DPI_DEFAULT;
  if (!Number.isInteger(dpi) || dpi < PRINT_DPI_MIN || dpi > PRINT_DPI_MAX) {
    throw new PrintSizeError(`dpi must be an integer from ${PRINT_DPI_MIN} to ${PRINT_DPI_MAX}.`);
  }

  const bleed = options.bleed === true;
  const cropMarks = options.cropMarks === true;
  const marginIn = Math.max(bleed ? PRINT_BLEED_INCHES : 0, cropMarks ? PRINT_CROP_MARK_INCHES : 0);

  const trimWidthIn = inchesOf(resolved.width, resolved.units);
  const trimHeightIn = inchesOf(resolved.height, resolved.units);
  const widthIn = trimWidthIn + marginIn * 2;
  const heightIn = trimHeightIn + marginIn * 2;

  const trimWidthPx = Math.round(trimWidthIn * dpi);
  const trimHeightPx = Math.round(trimHeightIn * dpi);
  const marginPx = Math.round(marginIn * dpi);
  const widthPx = Math.round(widthIn * dpi);
  const heightPx = Math.round(heightIn * dpi);

  const maxDimension = options.maxDimension ?? PRINT_MAX_DIMENSION;
  if (widthPx > maxDimension || heightPx > maxDimension) {
    const bleedNote =
      marginIn > 0 ? ` (${formatNumber(widthIn)} × ${formatNumber(heightIn)} in with margin)` : '';
    throw new PrintSizeError(
      `${resolved.label} at ${dpi} DPI needs ${widthPx} × ${heightPx} px${bleedNote}; the print export cap is ${maxDimension} px per side. Lower the DPI or choose a smaller print size.`
    );
  }

  const physicalWidth = resolved.units === 'in' ? widthIn : widthIn * 25.4;
  const physicalHeight = resolved.units === 'in' ? heightIn : heightIn * 25.4;

  return {
    preset: resolved,
    dpi,
    bleed,
    cropMarks,
    units: resolved.units,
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
    width: `${formatNumber(physicalWidth, 2)}${resolved.units}`,
    height: `${formatNumber(physicalHeight, 2)}${resolved.units}`
  };
}
