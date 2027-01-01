import { executeTemplateDrawSteps } from '@features/templates/runtime/execute-template-draw';
import type { TemplateDocument } from '@shared/templates';
import { useEffect, useRef, useState } from 'react';
import { PreviewLoading } from '@/components/ui/preview-loading';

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
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    try {
      const context = canvas.getContext('2d');
      if (!context) {
        setState('error');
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
      setState('ready');
    } catch {
      setState('error');
    }
  }, [document, highlightedStepIndex]);

  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-border/70 bg-white">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label ?? 'Template preview'}
        className="block max-h-full max-w-full shrink-0 object-contain"
      />
      {state === 'loading' ? (
        <PreviewLoading />
      ) : state === 'error' ? (
        <div role="alert" className="absolute inset-0 grid place-items-center bg-background">
          Could not draw this template.
        </div>
      ) : null}
    </div>
  );
}
