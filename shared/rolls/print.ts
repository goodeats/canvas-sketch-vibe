import {
  PRINT_PRESETS,
  type PrintSize,
  PrintSizeError,
  resolvePrintSize
} from '@canvas-sketch-vibe/triangle-core';
import { type PrintExportQuery, RollFeedInputError } from './feed.js';

export { PRINT_PRESETS, type PrintSize, resolvePrintSize };

/**
 * Read the print-export query from a roll PNG/SVG URL. Returns null when no print
 * option is present, so the existing `width` export path stays unchanged.
 * `size` / `preset` / `print` are aliases; `crop` / `cropMarks` / `crop-marks` are too.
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

/** Validate a raw print query into a resolved physical size (or null when absent). */
export function resolvePrintExport(query: PrintExportQuery | null): PrintSize | null {
  if (!query) return null;
  if (!query.size) {
    throw new RollFeedInputError(
      `print options need a size (${PRINT_PRESETS.map((preset) => preset.id).join(', ')}).`
    );
  }
  const bleed = booleanFlag(query.bleed, 'bleed');
  const cropMarks = booleanFlag(query.crop, 'crop');
  try {
    return resolvePrintSize(query.size, { dpi: dpiValue(query.dpi), bleed, cropMarks });
  } catch (error) {
    if (error instanceof PrintSizeError) throw new RollFeedInputError(error.message);
    throw error;
  }
}

/** File-name suffix for a print export, e.g. `18x24-300dpi-bleed`. */
export function printExportSuffix(size: PrintSize): string {
  return [`${size.preset.id}-${size.dpi}dpi`, size.bleed ? 'bleed' : '', size.cropMarks ? 'marks' : '']
    .filter(Boolean)
    .join('-');
}
