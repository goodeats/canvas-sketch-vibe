import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import type { SketchDocument, SketchDraft, SketchListItem } from '@shared/sketch';
import {
  buildDraftFromSketch,
  buildPreviewSketch,
  createEmptyDraft
} from '../model/sketch-draft';
import type { SketchWorkspaceMode } from '../model/sketch-workspace-mode';

interface UseSketchDraftOptions {
  mode: SketchWorkspaceMode;
  selectedSketch: SketchListItem | null;
  sketchId?: string;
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
  mode,
  selectedSketch,
  sketchId,
  isLoading,
  sketches,
  sketchCount,
  navigate
}: UseSketchDraftOptions): UseSketchDraftResult {
  const [draft, setDraft] = useState<SketchDraft>(() => createEmptyDraft(sketchCount));
  const selectedSketchSyncKey = selectedSketch
    ? `${selectedSketch.id}:${selectedSketch.updatedAt}`
    : null;

  useEffect(() => {
    if (selectedSketch && (!sketchId || selectedSketch.id === sketchId)) {
      setDraft(buildDraftFromSketch(selectedSketch));
      return;
    }

    if (mode === 'new') {
      setDraft(createEmptyDraft(sketchCount));
    }
  }, [mode, selectedSketchSyncKey, sketchCount, sketchId, selectedSketch]);

  useEffect(() => {
    if (!isLoading && mode === 'list' && sketches.length > 0) {
      navigate(`/sketches/${sketches[0].id}`, { replace: true });
    }
  }, [isLoading, mode, navigate, sketches]);

  const serializedDraft = useMemo(() => JSON.stringify(draft), [draft]);

  const previewSketch = useMemo(
    () => buildPreviewSketch(draft, selectedSketch),
    [serializedDraft, selectedSketchSyncKey]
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
