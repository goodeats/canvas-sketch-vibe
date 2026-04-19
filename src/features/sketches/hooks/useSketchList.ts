import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { SketchDocument } from '@shared/sketch';
import { fetchSketches } from '../api/sketchClient';

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

interface ReloadOptions {
  showLoading?: boolean;
}

interface UseSketchListResult {
  sketches: SketchDocument[];
  selectedSketch: SketchDocument | null;
  isLoading: boolean;
  error: string | null;
  setError: Dispatch<SetStateAction<string | null>>;
  setSketches: Dispatch<SetStateAction<SketchDocument[]>>;
  reloadSketches: (options?: ReloadOptions) => Promise<SketchDocument[]>;
}

export function useSketchList(sketchId?: string): UseSketchListResult {
  const [sketches, setSketches] = useState<SketchDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reloadSketches = useCallback(async ({ showLoading = false }: ReloadOptions = {}) => {
    if (showLoading) {
      setIsLoading(true);
    }

    try {
      const nextSketches = await fetchSketches();
      setSketches(nextSketches);
      setError(null);
      return nextSketches;
    } catch (loadError) {
      const message = getErrorMessage(loadError, 'Failed to load sketches.');
      setError(message);
      throw new Error(message);
    } finally {
      if (showLoading) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    setIsLoading(true);
    void reloadSketches({ showLoading: true }).catch(() => undefined);
  }, [reloadSketches]);

  const selectedSketch = useMemo(
    () => sketches.find((sketch) => sketch.id === sketchId) ?? null,
    [sketchId, sketches]
  );

  return {
    sketches,
    selectedSketch,
    isLoading,
    error,
    setError,
    setSketches,
    reloadSketches
  };
}
