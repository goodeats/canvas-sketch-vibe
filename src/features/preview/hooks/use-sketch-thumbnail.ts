import type { SketchDocument } from '@shared/sketch';
import { useEffect, useMemo, useRef, useState } from 'react';
import { peekSketchThumbnail, requestSketchThumbnail } from '../thumbnails/sketch-thumbnail';
import { sketchThumbnailKey } from '../thumbnails/sketch-thumbnail-key';

export type SketchThumbnailStatus = 'loading' | 'ready' | 'error';

interface ThumbnailResult {
  key: string;
  src: string | null;
  failed: boolean;
}

/**
 * Lazily render a 2D thumbnail when the artwork scrolls near the viewport.
 * Cached results appear immediately; changes to the sketch start a new render.
 */
export function useSketchThumbnail(sketch: SketchDocument) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sketchRef = useRef(sketch);
  sketchRef.current = sketch;
  const key = useMemo(() => sketchThumbnailKey(sketch), [sketch]);
  const cachedSrc = useMemo(() => peekSketchThumbnail(key), [key]);
  const [result, setResult] = useState<ThumbnailResult | null>(null);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) {
      return;
    }

    const currentSketch = sketchRef.current;
    let cancelled = false;

    const request = () => {
      void requestSketchThumbnail(currentSketch)
        .then((src) => {
          if (!cancelled) {
            setResult({ key, src, failed: false });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setResult({ key, src: null, failed: true });
          }
        });
    };

    if (typeof IntersectionObserver === 'undefined') {
      request();
      return () => {
        cancelled = true;
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) {
          return;
        }
        observer.disconnect();
        request();
      },
      { rootMargin: '200px' }
    );
    observer.observe(node);

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [key]);

  const src = cachedSrc ?? (result?.key === key ? result.src : null);
  const failed = !src && result?.key === key && result.failed;
  const status: SketchThumbnailStatus = src ? 'ready' : failed ? 'error' : 'loading';

  return { containerRef, src, status };
}
