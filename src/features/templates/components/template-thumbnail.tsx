import { executeTemplateDrawSteps } from '@features/templates/runtime/execute-template-draw';
import type { TemplateDocument } from '@shared/templates';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

interface TemplateThumbnailProps {
  document: TemplateDocument;
  className?: string;
  size?: number;
}

export function TemplateThumbnail({ document, className, size = 40 }: TemplateThumbnailProps) {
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

    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = size * pixelRatio;
    canvas.height = size * pixelRatio;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    executeTemplateDrawSteps(context, document, size / 2, size / 2);
  }, [document, size]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={cn('shrink-0 rounded-md border border-border/60 bg-white', className)}
    />
  );
}
