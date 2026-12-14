/**
 * Unified roll export orchestrator (PAT-237). CLI, HTTP, and MCP choose a format
 * and write or return the artifacts; rendering math stays in renderSvg /
 * renderPrintSvg / renderPlotSvg / renderPng.
 *
 * Node-only (PNG via @resvg). Import from `@canvas-sketch-vibe/triangle-core/png`.
 */

import { CLI_RERENDER_RECOVERY_HINT } from '../engines.js';
import { generatePinned } from '../generate.js';
import type { Recipe } from '../recipe/parse-recipe.js';
import type { Scene } from '../scene.js';
import { parseExportPixelWidth } from './export-width.js';
import {
  PRINT_PNG_MAX_PIXELS,
  type PrintSize,
  PrintSizeError,
  type PrintSizeInput,
  type PrintSizeOptions,
  resolvePrintSize
} from './print-size.js';
import { type PlotSvgOptions, renderPlotSvg } from './render-plot-svg.js';
import { renderPng } from './render-png.js';
import { renderPrintSvg } from './render-print.js';
import { renderSvg } from './render-svg.js';
import { svgAtPixelWidth } from './size-svg.js';

export type ExportRollFormat = 'png' | 'svg' | 'both';
export type ExportArtifactKind = 'png' | 'svg' | 'plot-svg';

export interface ExportArtifact {
  kind: ExportArtifactKind;
  /** PNG bytes, or SVG markup. */
  data: Buffer | string;
  extension: 'png' | 'svg';
  mimeType: 'image/png' | 'image/svg+xml';
  widthPx: number;
  heightPx: number;
  /** Present when this artifact came from a print-size export. */
  print?: PrintSize;
  plot?: boolean;
}

export interface ExportRollOptions {
  canvasWidth: number;
  canvasHeight: number;

  /**
   * Pre-built scene. Required for resize / print / plot / SVG unless
   * `recipe` + `seed` + `engineVersion` are provided for `generatePinned`.
   */
  scene?: Scene;
  recipe?: Recipe;
  seed?: string;
  engineVersion?: string;
  rollId?: string;
  recoveryHint?: string;

  /**
   * Stored PNG short-circuit: omit-width (or width === storedPngWidth) returns
   * these bytes unchanged without regenerating (PAT-83).
   */
  storedPng?: Buffer | Uint8Array;
  storedPngWidth?: number;

  /** Generic pixel width. Mutually exclusive with `print` and `plot`. */
  width?: number | string | null;
  /** Physical print size. Mutually exclusive with `width` and `plot`. */
  print?: PrintSizeInput | PrintSize;
  printOptions?: PrintSizeOptions;
  /** Plotter SVG. Mutually exclusive with `width` and `print`. */
  plot?: boolean;
  plotOptions?: PlotSvgOptions;

  /** Which artifacts to produce (ignored when `plot` is true). Default `png`. */
  format?: ExportRollFormat;
}

function isResolvedPrintSize(value: PrintSizeInput | PrintSize): value is PrintSize {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    'widthPx' in value &&
    'trimWidthIn' in value &&
    typeof (value as PrintSize).widthPx === 'number'
  );
}

function printOf(options: ExportRollOptions): PrintSize {
  const input = options.print;
  if (input === undefined) {
    throw new Error('exportRoll: print size is required for a print export.');
  }
  if (isResolvedPrintSize(input)) return input;
  return resolvePrintSize(input, options.printOptions);
}

function sceneOf(options: ExportRollOptions, widthForHint: number): Scene {
  if (options.scene) return options.scene;
  if (!options.recipe || options.seed === undefined || options.engineVersion === undefined) {
    throw new Error(
      'exportRoll needs a scene, or recipe + seed + engineVersion to generate one with the roll pin.'
    );
  }
  return generatePinned(options.recipe, options.seed, options.engineVersion, {
    rollId: options.rollId ?? 'export',
    width: widthForHint,
    recoveryHint: options.recoveryHint ?? CLI_RERENDER_RECOVERY_HINT
  });
}

function heightForWidth(width: number, canvasWidth: number, canvasHeight: number): number {
  return Math.max(1, Math.round((width * canvasHeight) / canvasWidth));
}

function pngArtifact(data: Buffer, widthPx: number, heightPx: number, print?: PrintSize): ExportArtifact {
  return {
    kind: 'png',
    data,
    extension: 'png',
    mimeType: 'image/png',
    widthPx,
    heightPx,
    ...(print ? { print } : {})
  };
}

function svgArtifact(
  data: string,
  widthPx: number,
  heightPx: number,
  extras: { print?: PrintSize; plot?: boolean } = {}
): ExportArtifact {
  return {
    kind: extras.plot ? 'plot-svg' : 'svg',
    data,
    extension: 'svg',
    mimeType: 'image/svg+xml',
    widthPx,
    heightPx,
    ...(extras.print ? { print: extras.print } : {}),
    ...(extras.plot ? { plot: true } : {})
  };
}

function wantsPng(format: ExportRollFormat): boolean {
  return format === 'png' || format === 'both';
}

function wantsSvg(format: ExportRollFormat): boolean {
  return format === 'svg' || format === 'both';
}

/**
 * Rasterize a print SVG at 1:1 pixels. Refuses sizes that would blow the Fly RAM
 * budget, and turns resvg failures into a clear PrintSizeError (SVG still works).
 */
function renderPrintPng(print: PrintSize, scene: Scene): Buffer {
  const pixels = print.widthPx * print.heightPx;
  if (pixels > PRINT_PNG_MAX_PIXELS) {
    throw new PrintSizeError(
      `${print.label} at ${print.dpi} DPI needs ${print.widthPx} × ${print.heightPx} px (${pixels.toLocaleString()} pixels); PNG rasterization is capped at ${PRINT_PNG_MAX_PIXELS.toLocaleString()} pixels on this host. Download the master SVG instead, or lower the DPI / choose a smaller print size.`
    );
  }
  try {
    return renderPng(renderPrintSvg(scene, print, { unit: 'pixel' }));
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new PrintSizeError(
      `Could not rasterize ${print.label} (${print.widthPx} × ${print.heightPx} px) to PNG: ${detail}. Download the master SVG instead, or choose a smaller print size.`
    );
  }
}

function storedPngBuffer(stored: Buffer | Uint8Array): Buffer {
  return Buffer.isBuffer(stored) ? stored : Buffer.from(stored);
}

/**
 * Produce structured export artifacts for a roll (or an in-memory scene).
 * Callers choose format and write or return the results; they do not assemble
 * renderSvg / renderPng / print / plot themselves.
 */
export function exportRoll(options: ExportRollOptions): ExportArtifact[] {
  const format = options.format ?? 'png';
  const hasWidth =
    options.width !== undefined && options.width !== null && String(options.width).trim() !== '';
  const hasPrint = options.print !== undefined;
  const hasPlot = options.plot === true;

  if (hasPlot && hasWidth) {
    throw new Error('exportRoll: plot is mutually exclusive with width.');
  }
  if (hasWidth && hasPrint) {
    throw new Error('exportRoll: width and print size are mutually exclusive; pass one of them.');
  }

  if (hasPlot) {
    const print = hasPrint ? printOf(options) : undefined;
    const scene = sceneOf(options, print?.widthPx ?? options.canvasWidth);
    const plot: PlotSvgOptions = {
      ...options.plotOptions,
      ...(print
        ? {
            widthIn: options.plotOptions?.widthIn ?? print.widthIn,
            heightIn: options.plotOptions?.heightIn ?? print.heightIn
          }
        : {})
    };
    const widthPx = print?.widthPx ?? options.canvasWidth;
    const heightPx = print?.heightPx ?? options.canvasHeight;
    return [svgArtifact(renderPlotSvg(scene, plot), widthPx, heightPx, { plot: true, print })];
  }

  if (hasPrint) {
    const print = printOf(options);
    const scene = sceneOf(options, print.widthPx);
    const artifacts: ExportArtifact[] = [];
    if (wantsPng(format)) {
      artifacts.push(pngArtifact(renderPrintPng(print, scene), print.widthPx, print.heightPx, print));
    }
    if (wantsSvg(format)) {
      artifacts.push(svgArtifact(renderPrintSvg(scene, print), print.widthPx, print.heightPx, { print }));
    }
    return artifacts;
  }

  const width = parseExportPixelWidth(hasWidth ? options.width : undefined);
  const widthPx = width ?? options.storedPngWidth ?? options.canvasWidth;
  const heightPx = heightForWidth(widthPx, options.canvasWidth, options.canvasHeight);
  const artifacts: ExportArtifact[] = [];

  if (wantsPng(format)) {
    const useStored =
      options.storedPng !== undefined &&
      (width === undefined || (options.storedPngWidth !== undefined && width === options.storedPngWidth));
    if (useStored && options.storedPng) {
      artifacts.push(pngArtifact(storedPngBuffer(options.storedPng), widthPx, heightPx));
    } else {
      const scene = sceneOf(options, widthPx);
      artifacts.push(
        pngArtifact(renderPng(renderSvg(scene), width === undefined ? {} : { width }), widthPx, heightPx)
      );
    }
  }

  if (wantsSvg(format)) {
    const scene = sceneOf(options, widthPx);
    const svg = svgAtPixelWidth(renderSvg(scene), width, options.canvasWidth, options.canvasHeight);
    artifacts.push(svgArtifact(svg, widthPx, heightPx));
  }

  return artifacts;
}
