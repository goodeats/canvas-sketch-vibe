import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import { buildSketchDraft } from '@shared/sketch';
import type { SketchDocument, SketchDraft } from '@shared/sketch';
import {
  buildDraftFromSketch,
  buildPreviewSketch,
  createEmptyDraft
} from '../model/sketchDraft';

interface UseSketchDraftOptions {
  selectedSketch: SketchDocument | null;
  sketchId?: string;
  pathname: string;
  isLoading: boolean;
  sketches: SketchDocument[];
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
  navigate
}: UseSketchDraftOptions): UseSketchDraftResult {
  const [draft, setDraft] = useState<SketchDraft>(createEmptyDraft());

  useEffect(() => {
    if (selectedSketch) {
      setDraft(buildDraftFromSketch(selectedSketch));
      return;
    }

    if (!sketchId && pathname === '/new') {
      setDraft(createEmptyDraft());
    }
  }, [pathname, selectedSketch, sketchId]);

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
    setDraft(selectedSketch ? buildDraftFromSketch(selectedSketch) : buildSketchDraft(draft.type));
  }, [draft.type, selectedSketch]);

  const startNewSketch = useCallback(() => {
    setDraft(createEmptyDraft());
  }, []);

  return {
    draft,
    setDraft,
    previewSketch,
    resetDraft,
    startNewSketch
  };
}
