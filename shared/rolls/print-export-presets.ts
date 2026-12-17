/**
 * Product-facing Print Export catalog (Printful / Shopify POD masters).
 * Pixel sizes resolve through triangle-core `PRINT_PRESETS` + `resolvePrintSize`
 * so CLI, HTTP, MCP, and the Export Sheet stay on one normalizer.
 */

import { PRINT_DPI_DEFAULT, type PrintPresetId, resolvePrintSize } from '@canvas-sketch-vibe/triangle-core';

export type PrintExportGroup = 'poster-canvas' | 'product' | 'paper';

export interface PrintExportPreset {
  /** Engine / API size id (`?size=` / `--size`). */
  id: PrintPresetId;
  /** Filename slug, e.g. `poster-18x24`. */
  slug: string;
  /** Designer-facing label. */
  label: string;
  /** Short physical size, e.g. `18 × 24 in`. */
  physicalLabel: string;
  /** Aspect ratio label, e.g. `3:4`. */
  aspectRatio: string;
  group: PrintExportGroup;
  /** Default product DPI (always 300 for Printful masters). */
  dpi: number;
}

/** Printful-oriented one-click masters shown first in the Export Sheet. */
export const PRINTFUL_EXPORT_PRESETS: readonly PrintExportPreset[] = [
  {
    id: '12x18',
    slug: 'poster-12x18',
    label: 'Poster / Canvas 12×18',
    physicalLabel: '12 × 18 in',
    aspectRatio: '2:3',
    group: 'poster-canvas',
    dpi: PRINT_DPI_DEFAULT
  },
  {
    id: '18x24',
    slug: 'poster-18x24',
    label: 'Poster / Canvas 18×24',
    physicalLabel: '18 × 24 in',
    aspectRatio: '3:4',
    group: 'poster-canvas',
    dpi: PRINT_DPI_DEFAULT
  },
  {
    id: '16x20',
    slug: 'poster-16x20',
    label: 'Poster / Canvas 16×20',
    physicalLabel: '16 × 20 in',
    aspectRatio: '4:5',
    group: 'poster-canvas',
    dpi: PRINT_DPI_DEFAULT
  },
  {
    id: '24x36',
    slug: 'poster-24x36',
    label: 'Poster / Canvas 24×36',
    physicalLabel: '24 × 36 in',
    aspectRatio: '2:3',
    group: 'poster-canvas',
    dpi: PRINT_DPI_DEFAULT
  },
  {
    id: 'mug-11oz',
    slug: 'mug-11oz',
    label: '11 oz Mug Wrap',
    physicalLabel: '9 × 3.67 in',
    aspectRatio: '27:11',
    group: 'product',
    dpi: PRINT_DPI_DEFAULT
  },
  {
    id: 'iphone-case',
    slug: 'iphone-case',
    label: 'iPhone Case',
    physicalLabel: '6 × 10.67 in',
    aspectRatio: '9:16',
    group: 'product',
    dpi: PRINT_DPI_DEFAULT
  },
  {
    id: 'sticker-5x5',
    slug: 'sticker-5x5',
    label: 'Sticker 5×5',
    physicalLabel: '5 × 5 in',
    aspectRatio: '1:1',
    group: 'product',
    dpi: PRINT_DPI_DEFAULT
  }
];

/** Extra paper sizes kept in the sheet under “More paper sizes”. */
export const PAPER_EXPORT_PRESETS: readonly PrintExportPreset[] = [
  {
    id: '8x10',
    slug: 'paper-8x10',
    label: '8 × 10 in',
    physicalLabel: '8 × 10 in',
    aspectRatio: '4:5',
    group: 'paper',
    dpi: PRINT_DPI_DEFAULT
  },
  {
    id: '11x14',
    slug: 'paper-11x14',
    label: '11 × 14 in',
    physicalLabel: '11 × 14 in',
    aspectRatio: '11:14',
    group: 'paper',
    dpi: PRINT_DPI_DEFAULT
  },
  {
    id: 'a4',
    slug: 'paper-a4',
    label: 'A4',
    physicalLabel: '210 × 297 mm',
    aspectRatio: '210:297',
    group: 'paper',
    dpi: PRINT_DPI_DEFAULT
  },
  {
    id: 'a3',
    slug: 'paper-a3',
    label: 'A3',
    physicalLabel: '297 × 420 mm',
    aspectRatio: '297:420',
    group: 'paper',
    dpi: PRINT_DPI_DEFAULT
  }
];

export const ALL_PRINT_EXPORT_PRESETS: readonly PrintExportPreset[] = [
  ...PRINTFUL_EXPORT_PRESETS,
  ...PAPER_EXPORT_PRESETS
];

export function findPrintExportPreset(id: string): PrintExportPreset | undefined {
  const normalized = id.trim().toLowerCase();
  return ALL_PRINT_EXPORT_PRESETS.find((preset) => preset.id === normalized);
}

/** Filename slug for a resolved print size (`poster-18x24`, else the size id). */
export function printExportFilenameSlug(sizeId: string): string {
  return findPrintExportPreset(sizeId)?.slug ?? sizeId;
}

/** Exact pixel box for a catalog preset at its default (or override) DPI. */
export function resolvePrintExportPixels(
  preset: PrintExportPreset,
  options: { dpi?: number; bleed?: boolean; cropMarks?: boolean } = {}
): { widthPx: number; heightPx: number; dpi: number } {
  const size = resolvePrintSize(preset.id, {
    dpi: options.dpi ?? preset.dpi,
    bleed: options.bleed,
    cropMarks: options.cropMarks
  });
  return { widthPx: size.widthPx, heightPx: size.heightPx, dpi: size.dpi };
}
