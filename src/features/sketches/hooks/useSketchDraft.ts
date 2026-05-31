import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import type { SketchDocument, SketchDraft, SketchListItem } from '@shared/sketch';
import {
  buildDraftFromSketch,
  buildPreviewSketch,
  createEmptyDraft
} from '../model/sketchDraft';

interface UseSketchDraftOptions {
  selectedSketch: SketchListItem | null;
  sketchId?: string;
  pathname: string;
  isLoading: boolean;
  sketches: SketchListItem[];
  sketchCount: number;
  navigate: NavigateFunction;
}

interface UseSketchDraftResult {
  draft: SketchDraft;
  setDraft: Dispatch<SetStateAction<SketchDraft>>;
  previewSketch: SketchDocument;
  resetDraft: () => void;
  startNewSketch: () => void;
}

export function useSketchDraft({
  selectedSketch,
  sketchId,
  pathname,
  isLoading,
  sketches,
  sketchCount,
  navigate
}: UseSketchDraftOptions): UseSketchDraftResult {
  const [draft, setDraft] = useState<SketchDraft>(() => createEmptyDraft(sketchCount));

  useEffect(() => {
    if (selectedSketch) {
      setDraft(buildDraftFromSketch(selectedSketch));
      return;
    }

    if (!sketchId && pathname === '/new') {
      setDraft(createEmptyDraft(sketchCount));
    }
  }, [pathname, selectedSketch, sketchCount, sketchId]);

  useEffect(() => {
    if (!isLoading && !sketchId && pathname === '/' && sketches.length > 0) {
      navigate(`/sketches/${sketches[0].id}`, { replace: true });
    }
  }, [isLoading, navigate, pathname, sketchId, sketches]);

  const previewSketch = useMemo(
    () => buildPreviewSketch(draft, selectedSketch),
    [draft, selectedSketch]
  );

  const resetDraft = useCallback(() => {
    setDraft(
      selectedSketch
        ? buildDraftFromSketch(selectedSketch)
        : createEmptyDraft(sketchCount)
    );
  }, [selectedSketch, sketchCount]);

  const startNewSketch = useCallback(() => {
    setDraft(createEmptyDraft(sketchCount));
  }, [sketchCount]);

  return {
    draft,
    setDraft,
    previewSketch,
    resetDraft,
    startNewSketch
  };
}
