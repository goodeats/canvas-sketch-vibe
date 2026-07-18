import type { TemplateDocument, TemplateLayerDrawParams, TemplatePathSegment } from '@shared/templates';
import { applyTemplatePathSteps, traceTemplateStepSegments } from '@shared/templates/execute-path';
import { getVisibleTemplateLayers, normalizeTemplateDocument, templateLayerDrawParams } from '@shared/templates/layers';

export { getTemplateDrawRadius } from '@shared/templates/draw-radius';

/** Fixed preview stroke — templates are line art, not fill shapes. */
export const TEMPLATE_PREVIEW_STROKE_COLOR = '#000000';
export const TEMPLATE_PREVIEW_HIGHLIGHT_COLOR = '#2563eb';
export const TEMPLATE_PREVIEW_LINE_WIDTH = 10;
export const TEMPLATE_PREVIEW_HIGHLIGHT_LINE_WIDTH = 12;

function strokeTemplateSegment(
  ctx: CanvasRenderingContext2D,
  segment: TemplatePathSegment,
  strokeStyle: string,
  lineWidth: number
): void {
  ctx.beginPath();

  if (segment.kind === 'bezier') {
    ctx.moveTo(segment.from.x, segment.from.y);
    ctx.bezierCurveTo(
      segment.cp1.x,
      segment.cp1.y,
      segment.cp2.x,
      segment.cp2.y,
      segment.to.x,
      segment.to.y
    );
  } else {
    ctx.moveTo(segment.from.x, segment.from.y);
    ctx.lineTo(segment.to.x, segment.to.y);
  }

  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = strokeStyle;
  ctx.stroke();
}

function drawTemplateLayerPath(
  ctx: CanvasRenderingContext2D,
  layer: TemplateLayerDrawParams,
  centerX: number,
  centerY: number
): void {
  ctx.save();
  ctx.translate(centerX, centerY);
  applyTemplatePathSteps(ctx, layer);
  ctx.lineWidth = TEMPLATE_PREVIEW_LINE_WIDTH;
  ctx.strokeStyle = TEMPLATE_PREVIEW_STROKE_COLOR;
  ctx.stroke();
  ctx.restore();
}

export function executeTemplateDrawSteps(
  ctx: CanvasRenderingContext2D,
  document: TemplateDocument,
  centerX: number,
  centerY: number,
  highlightedStepIndex: number | null = null
): void {
  const normalized = normalizeTemplateDocument(document);
  const activeLayerId = normalized.activeLayerId;

  for (const layer of getVisibleTemplateLayers(normalized)) {
    const params = templateLayerDrawParams(layer);
    drawTemplateLayerPath(ctx, params, centerX, centerY);

    if (layer.id === activeLayerId && highlightedStepIndex !== null) {
      const segments = traceTemplateStepSegments(params).filter(
        (segment) => segment.stepIndex === highlightedStepIndex
      );

      ctx.save();
      ctx.translate(centerX, centerY);

      for (const segment of segments) {
        strokeTemplateSegment(
          ctx,
          segment,
          TEMPLATE_PREVIEW_HIGHLIGHT_COLOR,
          TEMPLATE_PREVIEW_HIGHLIGHT_LINE_WIDTH
        );
      }

      ctx.restore();
    }
  }
}

/** Draw a single layer shape — used by thumbnails when only one layer matters. */
export function executeTemplateLayerDrawSteps(
  ctx: CanvasRenderingContext2D,
  layer: TemplateLayerDrawParams,
  centerX: number,
  centerY: number,
  highlightedStepIndex: number | null = null
): void {
  drawTemplateLayerPath(ctx, layer, centerX, centerY);

  if (highlightedStepIndex !== null) {
    const segments = traceTemplateStepSegments(layer).filter(
      (segment) => segment.stepIndex === highlightedStepIndex
    );

    ctx.save();
    ctx.translate(centerX, centerY);

    for (const segment of segments) {
      strokeTemplateSegment(
        ctx,
        segment,
        TEMPLATE_PREVIEW_HIGHLIGHT_COLOR,
        TEMPLATE_PREVIEW_HIGHLIGHT_LINE_WIDTH
      );
    }

    ctx.restore();
  }
}
