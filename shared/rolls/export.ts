/**
 * Unified export contract for web downloads, MCP resource links, and the Export Sheet.
 * Filenames, Content-Disposition, and last-used preset shape live here so every path agrees.
 */

export const EXPORT_FILENAME_MAX = 150;
export const EXPORT_BRAND_SLUG = 'traingles';
export const EXPORT_PRESET_STORAGE_KEY = 'traingles.export-preset.v1';
export const EXPORT_QUALITY_DEFAULT = 90;
export const EXPORT_QUALITY_MIN = 1;
export const EXPORT_QUALITY_MAX = 100;

export type ExportFileExtension = 'png' | 'svg' | 'webp' | 'jpg' | 'json';

export type ExportScaleFactor = 0.5 | 1 | 2 | 4;

export interface RollDownloadNameInput {
  /** Recipe / artwork title, or a preset id when no title exists. */
  title: string;
  /** Omitted on public shares unless the publisher opted the recipe (and seed) in. */
  seed?: string | null;
  widthPx: number;
  heightPx: number;
  extension: ExportFileExtension;
  /** Optional custom prefix, sanitized with the same rules. */
  prefix?: string | null;
  /**
   * Print product / paper slug (e.g. `poster-18x24`). When set, replaces the
   * `WxH` pixel token so downloads read like `<title>-<seed>-poster-18x24-300dpi.png`.
   */
  printSlug?: string | null;
  /** Physical print DPI only. Scale / custom-px exports omit this. */
  dpi?: number | null;
  plot?: boolean;
  bleed?: boolean;
  marks?: boolean;
}

export interface ExportMetadataPayload {
  recipe: unknown;
  seed: string;
  engineVersion: string;
  rollId: string | null;
  exportedAt: string;
}

export type ExportSheetMode = 'scale' | 'print' | 'custom';

/** Last-used Export Sheet preset persisted in localStorage. */
export interface ExportSheetPreset {
  format: 'png' | 'svg' | 'webp' | 'jpg';
  mode: ExportSheetMode;
  scale: ExportScaleFactor;
  customWidth: number | null;
  printSize: string | null;
  dpi: number;
  bleed: boolean;
  cropMarks: boolean;
  plot: boolean;
  includeMetadata: boolean;
  sidecar: boolean;
  prefix: string;
  quality: number;
}

export const DEFAULT_EXPORT_SHEET_PRESET: ExportSheetPreset = {
  format: 'png',
  mode: 'scale',
  scale: 1,
  customWidth: null,
  printSize: null,
  dpi: 300,
  bleed: false,
  cropMarks: false,
  plot: false,
  includeMetadata: true,
  sidecar: false,
  prefix: '',
  quality: EXPORT_QUALITY_DEFAULT
};

/** Keep `[a-zA-Z0-9._-]`, collapse other runs to `-`, trim, fall back to `roll`. */
export function sanitizeExportToken(value: string, fallback = 'roll'): string {
  return (
    value
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '') || fallback
  );
}

function asciiFallbackFilename(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7E]+/g, '_').replace(/["\\]/g, '_');
  return ascii || 'download.bin';
}

/**
 * Deterministic download name shared by web + MCP:
 * `[prefix-]traingles-{title}-{seed?}-{WxH}[-{dpi}dpi][-plot|-bleed|-marks].{ext}`
 */
export function buildRollDownloadName(input: RollDownloadNameInput): string {
  const parts: string[] = [];
  const prefix = input.prefix?.trim() ? sanitizeExportToken(input.prefix.trim(), '') : '';
  if (prefix) parts.push(prefix);
  parts.push(EXPORT_BRAND_SLUG);
  parts.push(sanitizeExportToken(input.title));
  const seed = input.seed?.trim();
  if (seed) parts.push(sanitizeExportToken(seed));
  const printSlug = input.printSlug?.trim() ? sanitizeExportToken(input.printSlug.trim(), '') : '';
  if (printSlug) {
    parts.push(printSlug);
  } else {
    parts.push(`${Math.max(1, Math.round(input.widthPx))}x${Math.max(1, Math.round(input.heightPx))}`);
  }
  if (input.dpi != null && Number.isFinite(input.dpi)) {
    parts.push(`${Math.round(input.dpi)}dpi`);
  }
  if (input.plot) parts.push('plot');
  if (input.bleed) parts.push('bleed');
  if (input.marks) parts.push('marks');

  let base = parts.join('-').replace(/-+/g, '-');
  const extension = sanitizeExportToken(input.extension, 'png');
  const maxBase = Math.max(1, EXPORT_FILENAME_MAX - extension.length - 1);
  if (base.length > maxBase) base = base.slice(0, maxBase).replace(/-+$/g, '') || EXPORT_BRAND_SLUG;
  return `${base}.${extension}`;
}

/** True when the request asked for a real download (`?download=1`). */
export function wantsAttachmentDownload(searchParams: URLSearchParams): boolean {
  const value = searchParams.get('download')?.trim().toLowerCase();
  return value === '1' || value === 'true' || value === 'yes' || value === 'on';
}

/**
 * RFC 6266 / 5987 Content-Disposition. Display GETs use `inline`; real downloads use
 * `attachment` plus an ASCII `filename` and UTF-8 `filename*`.
 */
export function contentDispositionHeader(disposition: 'inline' | 'attachment', filename: string): string {
  const safe = filename.replaceAll('"', '').replaceAll('\r', '').replaceAll('\n', '');
  const ascii = asciiFallbackFilename(safe);
  if (disposition === 'inline') {
    return `inline; filename="${ascii}"`;
  }
  const encoded = encodeURIComponent(safe).replace(/['()]/g, escape).replace(/\*/g, '%2A');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export function parseExportQuality(value: string | null): number {
  if (value === null || value.trim() === '') return EXPORT_QUALITY_DEFAULT;
  const quality = Number(value);
  if (!Number.isInteger(quality) || quality < EXPORT_QUALITY_MIN || quality > EXPORT_QUALITY_MAX) {
    throw new Error(`quality must be an integer from ${EXPORT_QUALITY_MIN} to ${EXPORT_QUALITY_MAX}.`);
  }
  return quality;
}

export function parseMetadataFlag(value: string | null, defaultValue = true): boolean {
  if (value === null || value.trim() === '') return defaultValue;
  const normalized = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on', 'include'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off', 'strip'].includes(normalized)) return false;
  throw new Error('metadata must be true or false.');
}

export function parseBooleanQueryFlag(value: string | null, name: string): boolean {
  if (value === null || value.trim() === '') return false;
  const normalized = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  throw new Error(`${name} must be true or false.`);
}

export function createExportMetadata(input: {
  recipe: unknown;
  seed: string;
  engineVersion: string;
  rollId?: string | null;
  exportedAt?: string;
}): ExportMetadataPayload {
  return {
    recipe: input.recipe,
    seed: input.seed,
    engineVersion: input.engineVersion,
    rollId: input.rollId ?? null,
    exportedAt: input.exportedAt ?? new Date().toISOString()
  };
}

/** Wrap an SVG string with a `<metadata>` block carrying the export payload. */
export function embedSvgMetadata(svg: string, payload: ExportMetadataPayload): string {
  const json = JSON.stringify(payload);
  const escaped = json
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const block = `<metadata id="traingles-export">${escaped}</metadata>`;
  if (/<metadata[\s>]/i.test(svg)) {
    return svg.replace(/<metadata[\s>][\s\S]*?<\/metadata>/i, block);
  }
  return svg.replace(/<svg\b([^>]*)>/i, `<svg$1>${block}`);
}

export function exportSidecarJson(payload: ExportMetadataPayload): string {
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function readStoredExportPreset(raw: string | null): ExportSheetPreset {
  if (!raw) return { ...DEFAULT_EXPORT_SHEET_PRESET };
  try {
    const parsed = JSON.parse(raw) as Partial<ExportSheetPreset>;
    return {
      ...DEFAULT_EXPORT_SHEET_PRESET,
      ...parsed,
      scale: ([0.5, 1, 2, 4].includes(parsed.scale as number)
        ? parsed.scale
        : DEFAULT_EXPORT_SHEET_PRESET.scale) as ExportScaleFactor,
      format: (['png', 'svg', 'webp', 'jpg'].includes(parsed.format as string)
        ? parsed.format
        : DEFAULT_EXPORT_SHEET_PRESET.format) as ExportSheetPreset['format'],
      mode: (['scale', 'print', 'custom'].includes(parsed.mode as string)
        ? parsed.mode
        : DEFAULT_EXPORT_SHEET_PRESET.mode) as ExportSheetMode,
      includeMetadata: parsed.includeMetadata !== false,
      sidecar: parsed.sidecar === true,
      plot: parsed.plot === true,
      bleed: parsed.bleed === true,
      cropMarks: parsed.cropMarks === true,
      prefix: typeof parsed.prefix === 'string' ? parsed.prefix : '',
      quality:
        typeof parsed.quality === 'number' &&
        Number.isInteger(parsed.quality) &&
        parsed.quality >= EXPORT_QUALITY_MIN &&
        parsed.quality <= EXPORT_QUALITY_MAX
          ? parsed.quality
          : EXPORT_QUALITY_DEFAULT,
      dpi:
        typeof parsed.dpi === 'number' && Number.isInteger(parsed.dpi)
          ? parsed.dpi
          : DEFAULT_EXPORT_SHEET_PRESET.dpi,
      customWidth:
        typeof parsed.customWidth === 'number' && Number.isInteger(parsed.customWidth)
          ? parsed.customWidth
          : null,
      printSize: typeof parsed.printSize === 'string' ? parsed.printSize : null
    };
  } catch {
    return { ...DEFAULT_EXPORT_SHEET_PRESET };
  }
}

export function scaleExportWidth(canvasWidth: number, scale: ExportScaleFactor): number {
  return Math.max(1, Math.round(canvasWidth * scale));
}

export function exportPresetLabel(preset: ExportSheetPreset): string {
  if (preset.mode === 'print' && preset.printSize) {
    return `${preset.format.toUpperCase()} · ${preset.printSize} @ ${preset.dpi} DPI`;
  }
  if (preset.mode === 'custom' && preset.customWidth) {
    return `${preset.format.toUpperCase()} · ${preset.customWidth}px`;
  }
  return `${preset.format.toUpperCase()} · ${preset.scale}×`;
}
