import { type ExportSaveOutcome, saveExportBlob } from '@features/export/share-export';
import type { ScriptTriangleSpec } from '@shared/sketch';
import {
  convertDistance,
  getEquilateralCircumradius,
  mergeExportSettings,
  type ResolvedExportSize,
  resolveExportPixelSize,
  type SketchDocument,
  type SketchExportSettings,
  type SketchParams
} from '@shared/sketch';
import { resolveTemplateDocumentForSketch } from '@shared/sketch/template-selection';
import { getVisibleTemplateLayers, templateLayerDrawParams } from '@shared/templates/layers';
import { traceTemplatePathPoints } from '@shared/templates/trace-path';
import { resolveTriangleSpecsAsync } from '../runtime/resolve-triangle-specs';
import { resolveTriangleSize } from '../runtime/triangle-generation';

type SketchTemplateParams = Pick<SketchParams, 'templateExampleId' | 'templateDocument'>;

interface ExportTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
}

function resolveExportTransform(
  size: ResolvedExportSize,
  frameWidth: number,
  frameHeight: number
): ExportTransform {
  if (size.units === 'px' && size.bleed === 0) {
    const scale = size.pixelWidth / frameWidth;
    return {
      offsetX: size.pixelWidth / 2,
      offsetY: size.pixelHeight / 2,
      scale
    };
  }

  const trimWidthPx = convertDistance(size.trimWidth, size.units, 'px', size.pixelsPerInch);
  const trimHeightPx = convertDistance(size.trimHeight, size.units, 'px', size.pixelsPerInch);
  const bleedPx = convertDistance(size.bleed, size.units, 'px', size.pixelsPerInch);
  const scale = Math.min(trimWidthPx / frameWidth, trimHeightPx / frameHeight);
  const contentWidth = frameWidth * scale;
  const contentHeight = frameHeight * scale;

  return {
    offsetX: bleedPx + (trimWidthPx - contentWidth) / 2 + contentWidth / 2,
    offsetY: bleedPx + (trimHeightPx - contentHeight) / 2 + contentHeight / 2,
    scale
  };
}

function drawTemplateFilledShape(
  context: CanvasRenderingContext2D,
  template: SketchTemplateParams,
  size: number,
  fillStyle: string,
  opacity: number
): void {
  const document = resolveTemplateDocumentForSketch(
    template.templateExampleId,
    size,
    template.templateDocument
  );

  for (const layer of getVisibleTemplateLayers(document)) {
    const points = traceTemplatePathPoints(templateLayerDrawParams(layer));

    if (points.length < 3) {
      continue;
    }

    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      context.lineTo(points[i].x, points[i].y);
    }
    context.closePath();
    context.globalAlpha = opacity;
    context.fillStyle = fillStyle;
    context.fill();
  }
}

function drawTriangle(
  context: CanvasRenderingContext2D,
  triangle: ScriptTriangleSpec,
  template: SketchTemplateParams
): void {
  const size = resolveTriangleSize(triangle);

  context.save();
  context.translate(triangle.x, triangle.y);
  context.rotate(triangle.rotationZ);

  if (triangle.strokeColor && triangle.lineWidth && triangle.lineWidth > 0) {
    const outerRadius = getEquilateralCircumradius(size) + triangle.lineWidth;
    const outerSize = outerRadius * Math.sqrt(3);
    drawTemplateFilledShape(context, template, outerSize, triangle.strokeColor, triangle.opacity);
  }

  drawTemplateFilledShape(context, template, size, triangle.color, triangle.opacity);
  context.restore();
}

function paintBackground(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  top: string,
  bottom: string
): void {
  const gradient = context.createLinearGradient(0, -height / 2, 0, height / 2);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  context.fillStyle = gradient;
  context.fillRect(-width / 2, -height / 2, width, height);
}

export async function renderSketchToCanvas(
  sketch: SketchDocument,
  exportSettings?: Partial<SketchExportSettings>
): Promise<HTMLCanvasElement> {
  const settings = mergeExportSettings(sketch.export ?? exportSettings);
  const { canvasWidth, canvasHeight, backgroundTop, backgroundBottom } = sketch.params;
  const size = resolveExportPixelSize(settings, canvasWidth, canvasHeight);
  const transform = resolveExportTransform(size, canvasWidth, canvasHeight);
  const triangles = await resolveTriangleSpecsAsync(sketch);

  const canvas = document.createElement('canvas');
  canvas.width = size.pixelWidth;
  canvas.height = size.pixelHeight;

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Could not create a 2D canvas for export.');
  }

  context.save();
  context.translate(transform.offsetX, transform.offsetY);
  context.scale(transform.scale, transform.scale);
  paintBackground(context, canvasWidth, canvasHeight, backgroundTop, backgroundBottom);

  // Match the preview camera’s Y-up coordinates for positions, rotations and template paths.
  context.scale(1, -1);
  for (const triangle of triangles) {
    drawTriangle(context, triangle, sketch.params);
  }

  context.restore();
  return canvas;
}

export async function exportSketchBlob(
  sketch: SketchDocument,
  exportSettings?: Partial<SketchExportSettings>
): Promise<Blob> {
  const settings = mergeExportSettings(sketch.export ?? exportSettings);
  const canvas = await renderSketchToCanvas(sketch, settings);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Export failed to produce an image.'));
          return;
        }
        resolve(blob);
      },
      settings.encoding,
      settings.encodingQuality
    );
  });
}

export function extensionForEncoding(encoding: SketchExportSettings['encoding']): string {
  switch (encoding) {
    case 'image/jpeg':
      return '.jpg';
    case 'image/webp':
      return '.webp';
    default:
      return '.png';
  }
}

export function buildExportFilename(sketchName: string, settings: SketchExportSettings): string {
  const safePrefix =
    settings.filePrefix
      .trim()
      .replace(/[^\w.-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'sketch';
  const safeName =
    sketchName
      .trim()
      .replace(/[^\w.-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'untitled';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `${safePrefix}-${safeName}-${stamp}${extensionForEncoding(settings.encoding)}`;
}

export async function downloadSketchExport(sketch: SketchDocument): Promise<ExportSaveOutcome> {
  const settings = mergeExportSettings(sketch.export);
  const blob = await exportSketchBlob(sketch, settings);
  return saveExportBlob(blob, {
    filename: buildExportFilename(sketch.name, settings),
    title: sketch.name,
    mimeType: settings.encoding
  });
}
