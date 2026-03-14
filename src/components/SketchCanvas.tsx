import { useEffect, useMemo, useRef } from 'react';
import type { CSSProperties } from 'react';
import type { SketchDocument } from '../../shared/sketch';
import { mountSketch, resolveSketch } from '../sketches/renderers';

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
    if (!frameRef.current) {
      return undefined;
    }

    if (resolution.error) {
      return undefined;
    }

    return mountSketch(frameRef.current, sketch);
  }, [resolution.error, sketch]);

  const backgroundStyle = useMemo<CSSProperties>(() => ({
    background: `radial-gradient(circle at top, ${resolution.sketch.params.backgroundTop} 0%, transparent 42%), linear-gradient(180deg, ${resolution.sketch.params.backgroundTop} 0%, ${resolution.sketch.params.backgroundBottom} 100%)`
  }), [resolution.sketch]);

  return (
    <div className="canvas-frame" ref={frameRef} style={backgroundStyle}>
      {resolution.error ? <div className="canvas-error">{resolution.error}</div> : null}
    </div>
  );
}
