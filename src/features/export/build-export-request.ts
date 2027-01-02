import {
  buildRollDownloadName,
  EXPORT_WIDTH_MAX,
  type ExportSheetPreset,
  scaleExportWidth
} from '@shared/rolls/feed';
import { printExportFilenameSlug, resolvePrintSize } from '@shared/rolls/print';

export type ExportTarget =
  | {
      kind: 'roll';
      rollId: string;
      title: string;
      seed: string;
      canvasWidth: number;
      canvasHeight: number;
      /** Optional flipbook caption, e.g. "Frame 4 of 7". */
      frameLabel?: string;
    }
  | {
      kind: 'lab';
      recipe: unknown;
      seed: string;
      engineVersion: string;
      title: string;
      canvasWidth: number;
      canvasHeight: number;
      frameLabel?: string;
    };

export function resolveExportPixels(
  preset: ExportSheetPreset,
  canvasWidth: number,
  canvasHeight: number
): { widthPx: number; heightPx: number; dpi?: number; error?: string } {
  if (preset.mode === 'print' && preset.printSize) {
    try {
      const size = resolvePrintSize(preset.printSize, {
        dpi: preset.dpi,
        bleed: preset.bleed,
        cropMarks: preset.cropMarks
      });
      return { widthPx: size.widthPx, heightPx: size.heightPx, dpi: size.dpi };
    } catch (error) {
      return {
        widthPx: canvasWidth,
        heightPx: canvasHeight,
        error: error instanceof Error ? error.message : 'That print size is not available.'
      };
    }
  }
  if (preset.mode === 'custom' && preset.customWidth) {
    const widthPx = preset.customWidth;
    if (widthPx < 64 || widthPx > EXPORT_WIDTH_MAX) {
      return {
        widthPx,
        heightPx: Math.max(1, Math.round((widthPx * canvasHeight) / canvasWidth)),
        error: `Width must be an integer from 64 to ${EXPORT_WIDTH_MAX}.`
      };
    }
    return {
      widthPx,
      heightPx: Math.max(1, Math.round((widthPx * canvasHeight) / canvasWidth))
    };
  }
  const widthPx = scaleExportWidth(canvasWidth, preset.scale);
  if (widthPx > EXPORT_WIDTH_MAX) {
    return {
      widthPx,
      heightPx: Math.max(1, Math.round((widthPx * canvasHeight) / canvasWidth)),
      error: `${preset.scale}× is ${widthPx}px wide; the export cap is ${EXPORT_WIDTH_MAX}px.`
    };
  }
  return {
    widthPx,
    heightPx: Math.max(1, Math.round((widthPx * canvasHeight) / canvasWidth))
  };
}

export function previewExportFilename(
  preset: ExportSheetPreset,
  target: ExportTarget
): { filename: string; error?: string; widthPx: number; heightPx: number } {
  const pixels = resolveExportPixels(preset, target.canvasWidth, target.canvasHeight);
  const filename = buildRollDownloadName({
    title: target.title,
    seed: target.seed,
    widthPx: pixels.widthPx,
    heightPx: pixels.heightPx,
    extension: preset.format,
    prefix: preset.prefix,
    printSlug: preset.mode === 'print' && preset.printSize ? printExportFilenameSlug(preset.printSize) : null,
    dpi: pixels.dpi,
    plot: preset.format === 'svg' && preset.plot,
    bleed: preset.mode === 'print' && preset.bleed,
    marks: preset.mode === 'print' && preset.cropMarks
  });
  return { filename, error: pixels.error, widthPx: pixels.widthPx, heightPx: pixels.heightPx };
}

export function rollExportHref(rollId: string, preset: ExportSheetPreset, canvasWidth: number): string {
  const params = new URLSearchParams();
  params.set('download', '1');
  if (preset.includeMetadata) params.set('metadata', '1');
  else params.set('metadata', '0');
  if (preset.prefix.trim()) params.set('prefix', preset.prefix.trim());
  if (preset.format === 'webp' || preset.format === 'jpg') {
    params.set('quality', String(preset.quality));
  }
  if (preset.format === 'svg' && preset.plot) params.set('plot', '1');

  if (preset.mode === 'print' && preset.printSize) {
    params.set('size', preset.printSize);
    params.set('dpi', String(preset.dpi));
    if (preset.bleed) params.set('bleed', '1');
    if (preset.cropMarks) params.set('crop', '1');
  } else if (preset.mode === 'custom' && preset.customWidth) {
    params.set('width', String(preset.customWidth));
  } else {
    const width = scaleExportWidth(canvasWidth, preset.scale);
    if (preset.scale !== 1) params.set('width', String(width));
  }

  return `/api/rolls/${encodeURIComponent(rollId)}.${preset.format}?${params.toString()}`;
}

export function labExportBody(target: Extract<ExportTarget, { kind: 'lab' }>, preset: ExportSheetPreset) {
  const body: Record<string, unknown> = {
    recipe: target.recipe,
    seed: target.seed,
    engineVersion: target.engineVersion,
    name: target.title,
    format: preset.format,
    includeMetadata: preset.includeMetadata,
    prefix: preset.prefix.trim() || null,
    plot: preset.format === 'svg' && preset.plot,
    quality: preset.quality,
    sidecar: false
  };
  if (preset.mode === 'print' && preset.printSize) {
    body.size = preset.printSize;
    body.dpi = preset.dpi;
    body.bleed = preset.bleed;
    body.cropMarks = preset.cropMarks;
  } else if (preset.mode === 'custom' && preset.customWidth) {
    body.width = preset.customWidth;
  } else {
    body.scale = preset.scale;
  }
  return body;
}
