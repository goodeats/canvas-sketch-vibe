import {
  PRINT_PRESETS,
  type PrintOrientation,
  type PrintPresetUnit,
  type PrintSize,
  PrintSizeError,
  resolvePrintSize
} from '@canvas-sketch-vibe/triangle-core';
import { type PrintExportQuery, RollFeedInputError } from './feed.js';

export {
  ALL_PRINT_EXPORT_PRESETS,
  findPrintExportPreset,
  PAPER_EXPORT_PRESETS,
  PRINTFUL_EXPORT_PRESETS,
  type PrintExportGroup,
  type PrintExportPreset,
  printExportFilenameSlug,
  resolvePrintExportPixels
} from './print-export-presets.js';

export { PRINT_PRESETS, type PrintSize, resolvePrintSize };

/**
 * Read the print-export query from a roll PNG/SVG URL. Returns null when no print
 * option is present, so the existing `width` export path stays unchanged.
 * `size` / `preset` / `print` / `paper`, `crop` / `cropMarks` / `crop-marks`, and
 * `units` / `unit` are aliases.
 */
export function readPrintExportQuery(searchParams: URLSearchParams): PrintExportQuery | null {
  const pick = (...names: string[]): string | null => {
    for (const name of names) {
      const value = searchParams.get(name)?.trim();
      if (value) return value;
    }
    return null;
  };

  const query: PrintExportQuery = {
    size: pick('size', 'preset', 'print', 'paper'),
    units: pick('units', 'unit'),
    orientation: pick('orientation', 'orient'),
    dpi: pick('dpi'),
    bleed: pick('bleed'),
    crop: pick('crop', 'crop-marks', 'cropMarks', 'marks')
  };
  const present = Object.values(query).some((value) => value !== null);
  return present ? query : null;
}

function booleanFlag(value: string | null, name: string): boolean {
  if (value === null) return false;
  const normalized = value.toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  const numeric = Number(normalized);
  if (Number.isFinite(numeric)) return numeric > 0;
  throw new RollFeedInputError(`${name} must be true or false.`);
}

function dpiValue(value: string | null): number | undefined {
  if (value === null) return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new RollFeedInputError('dpi must be an integer.');
  return parsed;
}

function unitsValue(value: string | null | undefined): PrintPresetUnit | undefined {
  if (value == null) return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'in' || normalized === 'inch' || normalized === 'inches') return 'in';
  if (normalized === 'mm' || normalized === 'millimetre' || normalized === 'millimeter') return 'mm';
  throw new RollFeedInputError('units must be in or mm.');
}

function orientationValue(value: string | null | undefined): PrintOrientation | undefined {
  if (value == null) return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'portrait' || normalized === 'landscape') return normalized;
  throw new RollFeedInputError('orientation must be portrait or landscape.');
}

/** Validate a raw print query into a resolved physical size (or null when absent). */
export function resolvePrintExport(query: PrintExportQuery | null): PrintSize | null {
  if (!query) return null;
  if (!query.size) {
    throw new RollFeedInputError(
      `print options need a size (${PRINT_PRESETS.map((preset) => preset.id).join(', ')}, or a custom size such as 8.5x11 or 210x297mm).`
    );
  }
  const bleed = booleanFlag(query.bleed, 'bleed');
  const cropMarks = booleanFlag(query.crop, 'crop');
  try {
    return resolvePrintSize(
      {
        preset: query.size,
        units: unitsValue(query.units),
        orientation: orientationValue(query.orientation)
      },
      { dpi: dpiValue(query.dpi), bleed, cropMarks }
    );
  } catch (error) {
    if (error instanceof PrintSizeError) throw new RollFeedInputError(error.message);
    throw error;
  }
}

/** File-name suffix for a print export, e.g. `18x24-300dpi-bleed` or `custom-8.5x11in-300dpi`. */
export function printExportSuffix(size: PrintSize): string {
  return [
    `${size.id}-${size.dpi}dpi`,
    size.orientation === 'landscape' ? 'landscape' : '',
    size.bleed ? 'bleed' : '',
    size.cropMarks ? 'marks' : ''
  ]
    .filter(Boolean)
    .join('-');
}
