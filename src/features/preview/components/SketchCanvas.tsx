import { useEffect, useMemo, useRef } from 'react';
import type { CSSProperties } from 'react';
import type { SketchDocument } from '@shared/sketch';
import { resolveSketch } from '../model/resolveSketch';
import { mountSketch } from '../runtime/triangleScene';

interface SketchCanvasProps {
  sketch: SketchDocument;
}

export function SketchCanvas({ sketch }: SketchCanvasProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const sketchSnapshot = useMemo(() => JSON.stringify(sketch), [sketch]);
  const resolution = useMemo(() => {
    try {
      return {
        sketch: resolveSketch(sketch).sketch,
        error: null as string | null
      };
    } catch (error) {
      return {
        sketch,
        error: error instanceof Error ? error.message : 'Script preview failed.'
      };
    }
  }, [sketch, sketchSnapshot]);

  useEffect(() => {
    if (!frameRef.current || resolution.error) {
      return undefined;
    }

    return mountSketch(frameRef.current, sketch);
  }, [resolution.error, sketch, sketchSnapshot]);

  const backgroundStyle = useMemo<CSSProperties>(() => ({
    background: `radial-gradient(circle at top, ${resolution.sketch.params.backgroundTop} 0%, transparent 42%), linear-gradient(180deg, ${resolution.sketch.params.backgroundTop} 0%, ${resolution.sketch.params.backgroundBottom} 100%)`
  }), [resolution.sketch]);

  const { canvasWidth, canvasHeight } = resolution.sketch.params;

  return (
    <div
      className="relative flex size-full items-center justify-center overflow-hidden"
      style={{ containerType: 'size' }}
    >
      <div
        className="relative flex items-center justify-center overflow-hidden"
        data-sketch-frame
        ref={frameRef}
        style={{
          aspectRatio: `${canvasWidth} / ${canvasHeight}`,
          width: `min(100cqw, calc(100cqh * ${canvasWidth} / ${canvasHeight}))`,
          height: `min(100cqh, calc(100cqw * ${canvasHeight} / ${canvasWidth}))`,
          ...backgroundStyle
        }}
      >
        {resolution.error ? (
          <div className="absolute inset-x-4 bottom-4 rounded-xl border border-destructive/40 bg-background/90 px-4 py-3 text-sm text-destructive shadow-lg">
            {resolution.error}
          </div>
        ) : null}
      </div>
    </div>
  );
}
