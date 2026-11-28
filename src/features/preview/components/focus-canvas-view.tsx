import type { SketchDocument } from '@shared/sketch';
import { PanZoomCanvas } from '@/components/canvas/pan-zoom-canvas';
import { SketchCanvas } from './sketch-canvas';

interface FocusCanvasViewProps {
  sketch: SketchDocument;
}

export function FocusCanvasView({ sketch }: FocusCanvasViewProps) {
  return (
    <PanZoomCanvas
      className="min-h-[420px] flex-1 rounded-2xl border border-border/70"
      contentClassName="!h-full !w-full"
      label="Focus preview"
      controlsLabel="Preview zoom controls"
      minScale={0.1}
      maxScale={6}
    >
      <SketchCanvas sketch={sketch} />
    </PanZoomCanvas>
  );
}
