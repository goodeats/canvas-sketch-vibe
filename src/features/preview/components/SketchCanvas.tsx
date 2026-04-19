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
  }, [sketch]);

  useEffect(() => {
    if (!frameRef.current || resolution.error) {
      return undefined;
    }

    return mountSketch(frameRef.current, sketch);
  }, [resolution.error, sketch]);

  const backgroundStyle = useMemo<CSSProperties>(() => ({
    background: `radial-gradient(circle at top, ${resolution.sketch.params.backgroundTop} 0%, transparent 42%), linear-gradient(180deg, ${resolution.sketch.params.backgroundTop} 0%, ${resolution.sketch.params.backgroundBottom} 100%)`
  }), [resolution.sketch]);

  return (
    <div className="relative min-h-[420px] flex-1 overflow-hidden rounded-2xl border border-border/70" ref={frameRef} style={backgroundStyle}>
      {resolution.error ? (
        <div className="absolute inset-x-4 bottom-4 rounded-xl border border-destructive/40 bg-background/90 px-4 py-3 text-sm text-destructive shadow-lg">
          {resolution.error}
        </div>
      ) : null}
    </div>
  );
}
