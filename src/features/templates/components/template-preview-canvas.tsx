import { executeTemplateDrawSteps } from '@features/templates/runtime/execute-template-draw';
import type { TemplateDocument } from '@shared/templates';
import { useEffect, useRef } from 'react';

/** Square canvas — 1:1 aspect avoids stretched equilateral triangles. */
export const TEMPLATE_PREVIEW_CANVAS_SIZE = 480;

interface TemplatePreviewCanvasProps {
  document: TemplateDocument;
  label?: string;
  highlightedStepIndex?: number | null;
}

export function TemplatePreviewCanvas({
  document,
  label,
  highlightedStepIndex = null
}: TemplatePreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const context = canvas.getContext('2d');
    if (!context) {
      return;
    }

    const size = TEMPLATE_PREVIEW_CANVAS_SIZE;
    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = size * pixelRatio;
    canvas.height = size * pixelRatio;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);

    executeTemplateDrawSteps(context, document, size / 2, size / 2, highlightedStepIndex);
  }, [document, highlightedStepIndex]);

  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-border/70 bg-white">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label ?? 'Template preview'}
        className="block max-h-full max-w-full shrink-0 object-contain"
      />
    </div>
  );
}
