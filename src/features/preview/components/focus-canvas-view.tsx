import { useRef } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import type { ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import type { SketchDocument } from '@shared/sketch';
import { PreviewZoomControls } from './preview-zoom-controls';
import { SketchCanvas } from './sketch-canvas';

interface FocusCanvasViewProps {
  sketch: SketchDocument;
}

export function FocusCanvasView({ sketch }: FocusCanvasViewProps) {
  const transformRef = useRef<ReactZoomPanPinchRef | null>(null);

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

      <PreviewZoomControls transformRef={transformRef} />
    </div>
  );
}
