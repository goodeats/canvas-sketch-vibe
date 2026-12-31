import type { SketchDraft, SketchListItem } from '@shared/sketch';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useSketchHistory } from '@/hooks/use-sketch-history';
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
  const { draft, edit: setDraft, loadDraft, savedDraft, history } = useSketchHistory(baseline);
  const submitted = useRef<SketchDraft | null>(null);
  const lastLocation = useRef(key);
  const lastAction = useRef(actionData);
  const lastSketchId = useRef(selectedSketch?.id ?? null);
  // After a successful save, RR may deliver actionData and the new location key in
  // separate renders. Absorb the late key change for the same sketch so we do not
  // wipe edits reconcileSave just preserved.
  const absorbSameSketchNavigation = useRef(false);

  // Saves REPLACE the same path with a new location key. Action data and that key can
  // commit in separate renders — ignore a stale failure when a newer submit snapshot
  // is already pending, or the baseline never catches up after a failed-then-ok save.
  useEffect(() => {
    const navigated = lastLocation.current !== key;
    const actionChanged = lastAction.current !== actionData;
    const sketchId = selectedSketch?.id ?? null;
    const sketchChanged = lastSketchId.current !== sketchId;
    if (actionChanged) lastAction.current = actionData;
    if (sketchChanged) {
      lastSketchId.current = sketchId;
      lastLocation.current = key;
      submitted.current = null;
      absorbSameSketchNavigation.current = false;
      const saved = load();
      setBaseline(saved);
      loadDraft(saved);
      return;
    }

    if (actionChanged && actionData?.ok === false) {
      if (navigated) lastLocation.current = key;
      submitted.current = null;
      absorbSameSketchNavigation.current = false;
      return;
    }

    if (actionChanged && actionData?.ok && submitted.current) {
      if (navigated) lastLocation.current = key;
      else absorbSameSketchNavigation.current = true;
      const snapshot = submitted.current;
      submitted.current = null;
      const saved = load();
      setBaseline(saved);
      savedDraft((current) => reconcileSave(saved, snapshot, current));
      return;
    }

    if (navigated && actionData?.ok === false) {
      lastLocation.current = key;
      return;
    }

    if (navigated) {
      lastLocation.current = key;
      if (submitted.current) return;
      if (absorbSameSketchNavigation.current) {
        absorbSameSketchNavigation.current = false;
        return;
      }
      absorbSameSketchNavigation.current = false;
      const saved = load();
      setBaseline(saved);
      loadDraft(saved);
    }
  }, [key, actionData, load, loadDraft, savedDraft, selectedSketch?.id]);

  const previewSketch = useMemo(() => buildPreviewSketch(draft, selectedSketch), [draft, selectedSketch]);
  return {
    draft,
    setDraft,
    history,
    previewSketch,
    isDirty: JSON.stringify(draft) !== JSON.stringify(baseline),
    resetDraft: () => setDraft(baseline),
    markSubmitted: (values?: SketchDraft) => {
      submitted.current = values ?? draft;
    }
  };
}
