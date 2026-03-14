import { useEffect, useMemo, useRef } from 'react';
import type { CSSProperties } from 'react';
import type { SketchDocument } from '../../shared/sketch';
import { mountSketch } from '../sketches/renderers';

interface SketchCanvasProps {
  sketch: SketchDocument;
}

export function SketchCanvas({ sketch }: SketchCanvasProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!frameRef.current) {
      return undefined;
    }

    return mountSketch(frameRef.current, sketch);
  }, [sketch]);

  const backgroundStyle = useMemo<CSSProperties>(() => ({
    background: `radial-gradient(circle at top, ${sketch.params.backgroundTop} 0%, transparent 42%), linear-gradient(180deg, ${sketch.params.backgroundTop} 0%, ${sketch.params.backgroundBottom} 100%)`
  }), [sketch]);

  return <div className="canvas-frame" ref={frameRef} style={backgroundStyle} />;
}
