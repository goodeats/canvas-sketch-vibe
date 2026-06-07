import type { TemplateDocument, TemplateDrawStep } from '@shared/templates';

/** Fixed preview stroke — templates are line art, not fill shapes. */
export const TEMPLATE_PREVIEW_STROKE_COLOR = '#000000';
export const TEMPLATE_PREVIEW_LINE_WIDTH = 10;

/** Matches getRadius in draw-layer-item-template-triangle.service.ts */
export function getTemplateDrawRadius(size: number): number {
  return size / Math.sqrt(3);
}

function resolveLineToY(radius: number, inset: number, yFactor: TemplateDrawStep['yFactor']): number {
  const multiplier = yFactor === 'inset' ? inset : yFactor ?? 1;
  return -radius * multiplier;
}

export function executeTemplateDrawSteps(
  ctx: CanvasRenderingContext2D,
  document: Pick<TemplateDocument, 'size' | 'inset' | 'rotationDeg' | 'steps'>,
  centerX: number,
  centerY: number
): void {
  const radius = getTemplateDrawRadius(document.size);

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate((document.rotationDeg * Math.PI) / 180);
  ctx.beginPath();

  for (const step of document.steps) {
    if (!step.visible) {
      continue;
    }

    switch (step.type) {
      case 'lineTo':
        ctx.lineTo(step.x ?? 0, resolveLineToY(radius, document.inset, step.yFactor));
        break;
      case 'rotate':
        ctx.rotate(step.angleRad ?? 0);
        break;
      case 'closePath':
        ctx.closePath();
        break;
      default:
        break;
    }
  }

  ctx.lineWidth = TEMPLATE_PREVIEW_LINE_WIDTH;
  ctx.strokeStyle = TEMPLATE_PREVIEW_STROKE_COLOR;
  ctx.stroke();
  ctx.restore();
}
