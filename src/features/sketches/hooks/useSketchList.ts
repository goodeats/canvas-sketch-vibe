import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { SketchDocument } from '@shared/sketch';
import { fetchSketches } from '../api/sketchClient';
import { sketchQueryKeys } from '../api/queryKeys';

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

interface UseSketchListResult {
  sketches: SketchDocument[];
  selectedSketch: SketchDocument | null;
  isLoading: boolean;
  error: string | null;
  refetchSketches: () => Promise<unknown>;
}

export function useSketchList(sketchId?: string): UseSketchListResult {
  const query = useQuery({
    queryKey: sketchQueryKeys.all,
    queryFn: fetchSketches
  });

  const sketches = query.data ?? [];

  const selectedSketch = useMemo(
    () => sketches.find((sketch) => sketch.id === sketchId) ?? null,
    [sketchId, sketches]
  );

  return {
    sketches,
    selectedSketch,
    isLoading: query.isLoading,
    error: query.error ? getErrorMessage(query.error, 'Failed to load sketches.') : null,
    refetchSketches: query.refetch
  };
}
