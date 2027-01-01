import type { ScriptTriangleSpec, SketchDocument } from '@shared/sketch';
import type { CSSProperties } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PreviewLoading } from '@/components/ui/preview-loading';
import { resolveSketch } from '../model/resolve-sketch';
import { resolveTriangleSpecsAsync } from '../runtime/resolve-triangle-specs';
import { mountSketch } from '../runtime/triangle-scene';

const PREVIEW_DEBOUNCE_MS = 200;

interface SketchCanvasProps {
  sketch: SketchDocument;
  /** Debounce remounts while sliders change (0 = immediate). */
  debounceMs?: number;
}

export function SketchCanvas({ sketch, debounceMs = PREVIEW_DEBOUNCE_MS }: SketchCanvasProps) {
  const [mounted, setMounted] = useState(false);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const cleanupRef = useRef<(() => void) | undefined>(undefined);
  const mountGenerationRef = useRef(0);
  const sketchIdRef = useRef(sketch.id);
  const sketchSnapshot = useMemo(() => JSON.stringify(sketch), [sketch]);
  const [resolvedTriangles, setResolvedTriangles] = useState<ScriptTriangleSpec[] | null>(null);
  const [triangleError, setTriangleError] = useState<string | null>(null);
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
    let cancelled = false;

    setResolvedTriangles(null);
    setTriangleError(null);

    if (resolution.error) {
      return undefined;
    }

    void resolveTriangleSpecsAsync(resolution.sketch)
      .then((triangles) => {
        if (!cancelled) {
          setResolvedTriangles(triangles);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setTriangleError(error instanceof Error ? error.message : 'Preview failed to load triangles.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [resolution.error, resolution.sketch, sketchSnapshot]);

  useEffect(() => {
    const disposeMountedSketch = () => {
      setMounted(false);
      cleanupRef.current?.();
      cleanupRef.current = undefined;
    };

    if (!frameRef.current || resolution.error || triangleError || !resolvedTriangles) {
      disposeMountedSketch();
      return undefined;
    }

    const sketchChanged = sketchIdRef.current !== sketch.id;
    sketchIdRef.current = sketch.id;
    const delay = sketchChanged || debounceMs <= 0 ? 0 : debounceMs;
    const mountGeneration = ++mountGenerationRef.current;

    disposeMountedSketch();

    const timeoutId = window.setTimeout(() => {
      if (mountGeneration !== mountGenerationRef.current || !frameRef.current) {
        return;
      }

      try {
        cleanupRef.current = mountSketch(frameRef.current, resolution.sketch, resolvedTriangles);
        setMounted(true);
      } catch {
        setTriangleError('Could not draw the preview. Try reloading.');
      }
    }, delay);

    return () => {
      window.clearTimeout(timeoutId);
      if (mountGeneration === mountGenerationRef.current) {
        disposeMountedSketch();
      }
    };
  }, [
    debounceMs,
    resolution.error,
    resolution.sketch,
    resolvedTriangles,
    sketch,
    sketchSnapshot,
    triangleError
  ]);

  useEffect(
    () => () => {
      cleanupRef.current?.();
    },
    []
  );

  const backgroundStyle = useMemo<CSSProperties>(
    () => ({
      background: `radial-gradient(circle at top, ${resolution.sketch.params.backgroundTop} 0%, transparent 42%), linear-gradient(180deg, ${resolution.sketch.params.backgroundTop} 0%, ${resolution.sketch.params.backgroundBottom} 100%)`
    }),
    [resolution.sketch]
  );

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
          ...(mounted ? backgroundStyle : {})
        }}
      ></div>
      {!mounted && !resolution.error && !triangleError ? <PreviewLoading /> : null}
      {resolution.error || triangleError ? (
        <div className="absolute inset-x-4 bottom-4 rounded-xl border border-destructive/40 bg-background/90 px-4 py-3 text-sm text-destructive shadow-lg">
          {resolution.error ?? triangleError}
        </div>
      ) : null}
    </div>
  );
}
