import { LAB_HISTORY_COALESCE_MS, LAB_HISTORY_MAX } from '@features/lab/lab-history';
import type { SketchDraft } from '@shared/sketch';
import { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

export const SketchHistoryContext = createContext<{
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
} | null>(null);

export function initial(draft: SketchDraft) {
  return {
    draft,
    past: [] as SketchDraft[],
    future: [] as SketchDraft[],
    group: null as { field: object; name?: string; time: number; pointer: number | null } | null,
    deletion: null as object | null
  };
}
type State = ReturnType<typeof initial>;
export function move(state: State, direction: 'past' | 'future'): State {
  const draft = state[direction].at(-1);
  if (!draft) return state;
  const other = direction === 'past' ? 'future' : 'past';
  return {
    ...initial(draft),
    [direction]: state[direction].slice(0, -1),
    [other]: [...state[other], state.draft]
  };
}

export function recordEdit(s: State, draft: SketchDraft, group: State['group'] = null): State {
  if (JSON.stringify(draft) === JSON.stringify(s.draft)) return s;
  const before = s.draft.layers ?? [],
    after = draft.layers ?? [];
  const structural =
    before.length !== after.length ||
    before.some((l, i) => l.id !== after[i].id || l.visible !== after[i].visible) ||
    s.draft.activeLayerId !== draft.activeLayerId ||
    s.draft.type !== draft.type;
  const last = s.group;
  const merge =
    !structural &&
    group &&
    last &&
    group.field === last.field &&
    group.name === last.name &&
    (group.time - last.time <= LAB_HISTORY_COALESCE_MS ||
      (group.pointer !== null && group.pointer === last.pointer));
  return {
    ...initial(draft),
    past: merge ? s.past : [...s.past, s.draft].slice(-LAB_HISTORY_MAX),
    group: structural ? null : group,
    deletion:
      before.length === after.length + 1 && after.every((l) => before.some((b) => b.id === l.id)) ? {} : null
  };
}

export function applySave(state: State, normalize: (draft: SketchDraft) => SketchDraft): State {
  return { ...state, draft: normalize(state.draft), group: null };
}

export function useSketchHistory(start: SketchDraft) {
  const [state, set] = useState(() => initial(start));
  const pointer = useRef<number | null>(null);
  const undo = useCallback(() => set((s) => move(s, 'past')), []);
  const redo = useCallback(() => set((s) => move(s, 'future')), []);
  useEffect(() => {
    function key(event: KeyboardEvent) {
      const target = event.target;
      if (event.defaultPrevented || event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey))
        return;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.matches('textarea,input:not([type=range],[type=checkbox],[type=radio])'))
      )
        return;
      const k = event.key.toLowerCase();
      if (k !== 'z' && !(event.ctrlKey && k === 'y')) return;
      event.preventDefault();
      if (k === 'y' || event.shiftKey) redo();
      else undo();
    }
    let sequence = 0;
    const down = () => {
      pointer.current = ++sequence;
    };
    const up = () => {
      pointer.current = null;
    };
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
    };
  }, [undo, redo]);

  const { deletion } = state;
  useEffect(() => {
    if (!deletion) return;
    const id = toast('Layer deleted', {
      action: { label: 'Undo', onClick: () => set((s) => (s.deletion === deletion ? move(s, 'past') : s)) }
    });
    return () => {
      toast.dismiss(id);
    };
  }, [deletion]);

  // Form subscriptions deliver detached snapshots. Keep them immutable so restores
  // can share the same draft with the preview and saved-state comparison.
  const edit = useCallback((draft: SketchDraft, name?: string) => {
    const field = document.activeElement;
    const group = field?.matches(
      'textarea,input:not([type=checkbox],[type=radio],[type=button]),[role=slider],[contenteditable=true]'
    )
      ? { field, name, time: Date.now(), pointer: pointer.current }
      : null;
    set((s) => recordEdit(s, draft, group));
  }, []);
  const loadDraft = useCallback((draft: SketchDraft) => set(initial(draft)), []);
  const savedDraft = useCallback(
    (normalize: (draft: SketchDraft) => SketchDraft) => set((s) => applySave(s, normalize)),
    []
  );
  return {
    draft: state.draft,
    edit,
    loadDraft,
    savedDraft,
    history: { undo, redo, canUndo: !!state.past.length, canRedo: !!state.future.length }
  };
}
