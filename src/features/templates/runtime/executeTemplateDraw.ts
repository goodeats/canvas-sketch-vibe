import type { TemplateDocument } from '@shared/templates';
import { traceTemplatePathPoints } from '@shared/templates/tracePath';

export { getTemplateDrawRadius } from '@shared/templates/drawRadius';

/** Fixed preview stroke — templates are line art, not fill shapes. */
export const TEMPLATE_PREVIEW_STROKE_COLOR = '#000000';
export const TEMPLATE_PREVIEW_LINE_WIDTH = 10;

function strokeTracedPath(
  ctx: CanvasRenderingContext2D,
  document: Pick<TemplateDocument, 'size' | 'inset' | 'rotationDeg' | 'steps'>
): void {
  const points = traceTemplatePathPoints(document);
  if (points.length === 0) {
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.closePath();
}

export function executeTemplateDrawSteps(
  ctx: CanvasRenderingContext2D,
  document: Pick<TemplateDocument, 'size' | 'inset' | 'rotationDeg' | 'steps'>,
  centerX: number,
  centerY: number
): void {
  ctx.save();
  ctx.translate(centerX, centerY);
  strokeTracedPath(ctx, document);
  ctx.lineWidth = TEMPLATE_PREVIEW_LINE_WIDTH;
  ctx.strokeStyle = TEMPLATE_PREVIEW_STROKE_COLOR;
  ctx.stroke();
  ctx.restore();
}
