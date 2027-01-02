import { executeTemplateDrawSteps } from '@features/templates/runtime/execute-template-draw';
import type { TemplateDocument } from '@shared/templates';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

interface TemplateThumbnailProps {
  document: TemplateDocument;
  /** Sets the displayed size. The shape always fills the tile, whatever its own size. */
  className?: string;
}

const THUMBNAIL_PIXELS = 320;
/** View width as a multiple of the largest layer. Leaves room for star points and the stroke. */
const THUMBNAIL_MARGIN = 1.8;

export function TemplateThumbnail({ document, className }: TemplateThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) {
      return;
    }

    canvas.width = THUMBNAIL_PIXELS;
    canvas.height = THUMBNAIL_PIXELS;
    const largestLayer = Math.max(...document.layers.map((layer) => layer.size));
    const view = Math.max(1, largestLayer) * THUMBNAIL_MARGIN;
    const scale = THUMBNAIL_PIXELS / view;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, view, view);
    executeTemplateDrawSteps(context, document, view / 2, view / 2);
  }, [document]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={cn('shrink-0 rounded-md border border-hairline bg-white', className)}
    />
  );
}
