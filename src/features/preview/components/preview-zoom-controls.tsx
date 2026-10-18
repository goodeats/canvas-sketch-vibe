import { MaximizeIcon, ZoomInIcon, ZoomOutIcon } from 'lucide-react';
import type { RefObject } from 'react';
import type { ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { Button } from '@/components/ui/button';

interface PreviewZoomControlsProps {
  transformRef: RefObject<ReactZoomPanPinchRef | null>;
  ariaLabel?: string;
}

export function PreviewZoomControls({
  transformRef,
  ariaLabel = 'Preview zoom controls'
}: PreviewZoomControlsProps) {
  const handleZoomIn = () => transformRef.current?.zoomIn();
  const handleZoomOut = () => transformRef.current?.zoomOut();
  const handleReset = () => transformRef.current?.resetTransform();

  return (
    <div
      className="pointer-events-auto absolute bottom-3 right-3 flex items-center gap-1 rounded-full border border-border/70 bg-background/85 p-1 shadow-sm backdrop-blur"
      role="toolbar"
      aria-label={ariaLabel}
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
  );
}
