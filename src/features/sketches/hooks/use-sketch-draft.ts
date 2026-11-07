import type { SketchDocument, SketchDraft, SketchListItem } from '@shared/sketch';
import type { Dispatch, SetStateAction } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildDraftFromSketch, buildPreviewSketch, createEmptyDraft } from '../model/sketch-draft';
import type { SketchWorkspaceMode } from '../model/sketch-workspace-mode';

interface UseSketchDraftOptions {
  mode: SketchWorkspaceMode;
  selectedSketch: SketchListItem | null;
  sketchCount: number;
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
  sketchCount
}: UseSketchDraftOptions): UseSketchDraftResult {
  const [draft, setDraft] = useState<SketchDraft>(() => createEmptyDraft(sketchCount));
  const selectedSketchSyncKey = selectedSketch ? `${selectedSketch.id}:${selectedSketch.updatedAt}` : null;

  useEffect(() => {
    if (selectedSketch) {
      setDraft(buildDraftFromSketch(selectedSketch));
      return;
    }

    if (mode === 'new') {
      setDraft(createEmptyDraft(sketchCount));
    }
  }, [mode, selectedSketchSyncKey, sketchCount, selectedSketch]);

  const serializedDraft = useMemo(() => JSON.stringify(draft), [draft]);

  const previewSketch = useMemo(
    () => buildPreviewSketch(draft, selectedSketch),
    [serializedDraft, selectedSketchSyncKey]
  );

  const resetDraft = useCallback(() => {
    setDraft(selectedSketch ? buildDraftFromSketch(selectedSketch) : createEmptyDraft(sketchCount));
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
