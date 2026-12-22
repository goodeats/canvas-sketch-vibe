import type { LayerDraft, RecipeDraft } from './lab-draft';
import type { LayerSwatchHidden } from './lab-swatches';

/** Working Lab document snapshot for undo/redo (PAT-303). */
export type LabHistorySnapshot = {
  recipe: RecipeDraft;
  seed: string;
  engineVersion: string;
  layerKeys: string[];
  hidden: boolean[];
  swatchHidden: LayerSwatchHidden[];
  selectedLayerKey: string | null;
};

export const LAB_HISTORY_MAX = 100;
export const LAB_HISTORY_COALESCE_MS = 600;

export type LabHistoryPushOptions = {
  /** Continuous edits that share this key merge into one undo step. */
  coalesceKey?: string | null;
  /** Extend coalescing while a pointer/keyboard drag is active. */
  dragging?: boolean;
  /** Injectable clock for tests. */
  now?: number;
};

export type LabHistory = {
  push(snapshot: LabHistorySnapshot, options?: LabHistoryPushOptions): void;
  undo(current: LabHistorySnapshot): LabHistorySnapshot | null;
  redo(current: LabHistorySnapshot): LabHistorySnapshot | null;
  canUndo(): boolean;
  canRedo(): boolean;
  clear(): void;
  /** Test helper: how many undo entries are stored. */
  size(): number;
};

function cloneSnapshot(snapshot: LabHistorySnapshot): LabHistorySnapshot {
  return structuredClone(snapshot);
}

/**
 * Pure snapshot stack for Lab. No React. Records pre-change snapshots;
 * continuous edits coalesce when they share a key within ~600ms or while dragging.
 */
export function createLabHistory(maxEntries = LAB_HISTORY_MAX): LabHistory {
  const undoStack: LabHistorySnapshot[] = [];
  const redoStack: LabHistorySnapshot[] = [];
  let lastCoalesceKey: string | null = null;
  let lastCoalesceAt = 0;

  function clearCoalesce() {
    lastCoalesceKey = null;
    lastCoalesceAt = 0;
  }

  return {
    push(snapshot, options = {}) {
      const now = options.now ?? Date.now();
      const key = options.coalesceKey ?? null;
      if (
        key !== null &&
        key === lastCoalesceKey &&
        (options.dragging === true || now - lastCoalesceAt <= LAB_HISTORY_COALESCE_MS)
      ) {
        lastCoalesceAt = now;
        return;
      }

      undoStack.push(cloneSnapshot(snapshot));
      if (undoStack.length > maxEntries) undoStack.shift();
      redoStack.length = 0;
      lastCoalesceKey = key;
      lastCoalesceAt = now;
    },

    undo(current) {
      const previous = undoStack.pop();
      if (!previous) return null;
      redoStack.push(cloneSnapshot(current));
      clearCoalesce();
      return previous;
    },

    redo(current) {
      const next = redoStack.pop();
      if (!next) return null;
      undoStack.push(cloneSnapshot(current));
      clearCoalesce();
      return next;
    },

    canUndo() {
      return undoStack.length > 0;
    },

    canRedo() {
      return redoStack.length > 0;
    },

    clear() {
      undoStack.length = 0;
      redoStack.length = 0;
      clearCoalesce();
    },

    size() {
      return undoStack.length;
    }
  };
}

/** True when a layer draft is deep-equal enough for no-op detection via reference or JSON. */
export function layerAt(recipe: RecipeDraft | null, index: number): LayerDraft | undefined {
  return recipe?.layers[index];
}
