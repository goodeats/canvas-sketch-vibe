/**
 * Generic pixel-width bounds for roll export (CLI `--width`, HTTP `?width=`, MCP
 * `get_roll_image` / `roll` width). Physical print sizes use `PRINT_MAX_DIMENSION`.
 */

export const EXPORT_WIDTH_MIN = 64;
export const EXPORT_WIDTH_MAX = 4096;

export class ExportWidthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExportWidthError';
  }
}

/** True when `width` is an integer inside the shared export bounds. */
export function isExportPixelWidth(width: unknown): width is number {
  return (
    typeof width === 'number' &&
    Number.isInteger(width) &&
    width >= EXPORT_WIDTH_MIN &&
    width <= EXPORT_WIDTH_MAX
  );
}

/**
 * Parse a generic export pixel width. Accepts a number or a numeric string.
 * Empty / nullish input returns `undefined` (callers treat that as "stored original").
 */
export function parseExportPixelWidth(value: number | string | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string' && value.trim() === '') return undefined;
  const width = typeof value === 'number' ? value : Number(value);
  if (!isExportPixelWidth(width)) {
    throw new ExportWidthError(`width must be an integer from ${EXPORT_WIDTH_MIN} to ${EXPORT_WIDTH_MAX}.`);
  }
  return width;
}
