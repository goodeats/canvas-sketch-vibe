import type { SketchDraft, SketchListItem } from '@shared/sketch';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { buildDraftFromSketch, buildPreviewSketch, createEmptyDraft } from '../model/sketch-draft';
import type { SketchWorkspaceMode } from '../model/sketch-workspace-mode';

interface UseSketchDraftOptions {
  actionData?: { ok: boolean };
  mode: SketchWorkspaceMode;
  selectedSketch: SketchListItem | null;
  sketchCount: number;
}

export function reconcileSave(saved: SketchDraft, submitted: SketchDraft, current: SketchDraft) {
  const result = { ...saved };
  for (const key of Object.keys(current) as (keyof SketchDraft)[]) {
    if (JSON.stringify(current[key]) !== JSON.stringify(submitted[key])) {
      Object.assign(result, { [key]: current[key] });
    }
  }
  return result;
}

export function useSketchDraft({ actionData, selectedSketch, sketchCount }: UseSketchDraftOptions) {
  const { key } = useLocation();
  const load = useCallback(
    () => (selectedSketch ? buildDraftFromSketch(selectedSketch) : createEmptyDraft(sketchCount)),
    [selectedSketch, sketchCount]
  );
  const [baseline, setBaseline] = useState(load);
  const [draft, setDraft] = useState(baseline);
  const submitted = useRef<SketchDraft | null>(null);
  const lastLocation = useRef(key);

  // Only committed navigations replace a draft. Loader revalidation alone isn't a save.
  useEffect(() => {
    if (lastLocation.current === key) return;
    lastLocation.current = key;
    const snapshot = submitted.current;
    submitted.current = null;
    if (actionData?.ok === false) return;
    const saved = load();
    setBaseline(saved);
    setDraft((current) => (actionData?.ok && snapshot ? reconcileSave(saved, snapshot, current) : saved));
  }, [key, actionData, load]);

  const previewSketch = useMemo(() => buildPreviewSketch(draft, selectedSketch), [draft, selectedSketch]);
  return {
    draft,
    setDraft,
    previewSketch,
    isDirty: JSON.stringify(draft) !== JSON.stringify(baseline),
    resetDraft: () => setDraft(baseline),
    markSubmitted: () => {
      submitted.current = draft;
    }
  };
}
