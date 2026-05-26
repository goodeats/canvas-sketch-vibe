import { useRef } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import type { ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { MaximizeIcon, ZoomInIcon, ZoomOutIcon } from 'lucide-react';
import type { SketchDocument } from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { SketchCanvas } from './SketchCanvas';

interface FocusCanvasViewProps {
  sketch: SketchDocument;
}

export function FocusCanvasView({ sketch }: FocusCanvasViewProps) {
  const transformRef = useRef<ReactZoomPanPinchRef | null>(null);

  const handleZoomIn = () => transformRef.current?.zoomIn();
  const handleZoomOut = () => transformRef.current?.zoomOut();
  const handleReset = () => transformRef.current?.resetTransform();

  return (
    <div className="relative flex min-h-[420px] flex-1 overflow-hidden rounded-2xl border border-border/70">
      <TransformWrapper
        ref={transformRef}
        minScale={1}
        maxScale={6}
        initialScale={1}
        centerOnInit
        wheel={{ step: 0.15 }}
        doubleClick={{ mode: 'reset' }}
        panning={{ velocityDisabled: true }}
      >
        <TransformComponent
          wrapperClass="!h-full !w-full"
          contentClass="!h-full !w-full"
        >
          <SketchCanvas sketch={sketch} />
        </TransformComponent>
      </TransformWrapper>

      <div
        className="pointer-events-auto absolute bottom-3 right-3 flex items-center gap-1 rounded-full border border-border/70 bg-background/85 p-1 shadow-sm backdrop-blur"
        role="toolbar"
        aria-label="Preview zoom controls"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
        >
          <ZoomOutIcon />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={handleReset}
          aria-label="Fit to view"
          title="Fit to view (double-click)"
        >
          <MaximizeIcon />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={handleZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
        >
          <ZoomInIcon />
        </Button>
      </div>
    </div>
  );
}
