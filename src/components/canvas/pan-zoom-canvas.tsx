import { MaximizeIcon, RotateCcwIcon, ZoomInIcon, ZoomOutIcon } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/utils';

const ANIMATION_MS = 180;

interface PanZoomCanvasProps {
  children: ReactNode;
  /** Classes for the stage around the transformed content. */
  className?: string;
  /** Classes for the transform content element. */
  contentClassName?: string;
  /** Unscaled padding around the content, in canvas pixels. Included in fit. */
  contentPadding?: number;
  /** Accessible name for the stage. */
  label: string;
  /** Accessible name for the zoom toolbar. */
  controlsLabel?: string;
  /** Fit again when this changes, e.g. after an aspect chip changes the frame. */
  fitKey?: string | number;
  /** Fit is capped below 1 so a tall frame fits with margin around it. */
  minScale?: number;
  maxScale?: number;
  initialScale?: number;
  /** Free panning in every direction (Lab) or keep content near the stage bounds. */
  limitToBounds?: boolean;
  showControls?: boolean;
}

/**
 * Shared pan/zoom stage used by Lab, Focus, and Board. One TransformWrapper
 * implementation: trackpad and touch pinch, wheel zoom, drag/Space+drag/
 * middle-drag pan, double-click fit, and a visible zoom readout.
 */
export function PanZoomCanvas({
  children,
  className,
  contentClassName,
  contentPadding,
  label,
  controlsLabel = 'Zoom controls',
  fitKey,
  minScale = 0.05,
  maxScale = 8,
  initialScale = 1,
  limitToBounds = true,
  showControls = true
}: PanZoomCanvasProps) {
  const transformRef = useRef<ReactZoomPanPinchRef | null>(null);
  const [scale, setScale] = useState(initialScale);
  const lastFitKey = useRef(fitKey);

  const fitToView = useCallback(() => {
    void transformRef.current?.fitToView({ animationTime: ANIMATION_MS });
  }, []);

  useEffect(() => {
    if (fitKey === undefined || lastFitKey.current === fitKey) return;
    lastFitKey.current = fitKey;
    // Let the size observer see the new frame first; an immediate fit animation
    // would be cancelled by its resize alignment before the scale settles.
    const timeout = window.setTimeout(fitToView, 0);
    return () => window.clearTimeout(timeout);
  }, [fitKey, fitToView]);

  const zoomIn = () => void transformRef.current?.zoomIn(0.25, ANIMATION_MS);
  const zoomOut = () => void transformRef.current?.zoomOut(0.25, ANIMATION_MS);
  const resetToHundred = () => void transformRef.current?.centerView(1, ANIMATION_MS);

  return (
    <section
      className={cn('relative flex overflow-hidden', className)}
      aria-label={label}
      data-pan-zoom-canvas
    >
      <TransformWrapper
        ref={transformRef}
        minScale={minScale}
        maxScale={maxScale}
        initialScale={initialScale}
        fitOnInit
        limitToBounds={limitToBounds}
        wheel={{ step: 0.0015 }}
        panning={{ velocityDisabled: true, allowRightClickPan: false }}
        doubleClick={{ mode: 'reset' }}
        onInit={(ref) => setScale(ref.state.scale)}
        onTransform={(_ref, state) => setScale(state.scale)}
      >
        <TransformComponent
          wrapperClass="!h-full !w-full"
          contentClass={contentClassName}
          contentStyle={contentPadding ? { padding: contentPadding } : undefined}
        >
          {children}
        </TransformComponent>
      </TransformWrapper>

      {showControls ? (
        <CanvasZoomControls
          scale={scale}
          ariaLabel={controlsLabel}
          onZoomOut={zoomOut}
          onZoomIn={zoomIn}
          onFit={fitToView}
          onReset={resetToHundred}
        />
      ) : null}
    </section>
  );
}

function CanvasZoomControls({
  scale,
  ariaLabel,
  onZoomOut,
  onZoomIn,
  onFit,
  onReset
}: {
  scale: number;
  ariaLabel: string;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFit: () => void;
  onReset: () => void;
}) {
  const percent = Math.round(scale * 100);

  return (
    <div
      className="pointer-events-auto absolute bottom-3 left-1/2 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-0.5 rounded-full border border-border/70 bg-background/85 p-1 shadow-sm backdrop-blur"
      role="toolbar"
      aria-label={ariaLabel}
      data-zoom-toolbar=""
    >
      <IconButton
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 flex-col gap-0 rounded-full"
        tooltipSide="top"
        onClick={onZoomOut}
        label="Zoom out"
      >
        <ZoomOutIcon />
        <span className="font-normal text-[10px] leading-none sm:hidden">Out</span>
      </IconButton>
      <span
        className="min-w-12 text-center font-mono text-muted-foreground text-xs tabular-nums"
        data-zoom-scale
      >
        {percent}%
      </span>
      <IconButton
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 flex-col gap-0 rounded-full"
        tooltipSide="top"
        onClick={onZoomIn}
        label="Zoom in"
      >
        <ZoomInIcon />
        <span className="font-normal text-[10px] leading-none sm:hidden">In</span>
      </IconButton>
      <span className="mx-0.5 h-6 w-px bg-border" aria-hidden="true" />
      <IconButton
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 flex-col gap-0 rounded-full"
        tooltipSide="top"
        onClick={onFit}
        label="Fit to view"
      >
        <MaximizeIcon />
        <span className="font-normal text-[10px] leading-none sm:hidden">Fit</span>
      </IconButton>
      <IconButton
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 flex-col gap-0 rounded-full"
        tooltipSide="top"
        onClick={onReset}
        label="Reset to 100%"
      >
        <RotateCcwIcon />
        <span className="font-normal text-[10px] leading-none sm:hidden">Reset</span>
      </IconButton>
    </div>
  );
}
