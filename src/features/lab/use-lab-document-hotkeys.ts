import { useHotkey, useHotkeys } from '@tanstack/react-hotkeys';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { downloadExport, toastExportSuccess } from '@/features/export/download-export';
import type { ReadyExport } from '@/features/export/share-export';
import { loadExportPreset } from '@/features/export/use-export-preset';
import {
  CLIPBOARD_PERMISSION_TOAST,
  layerPasteBlockedByCap,
  parseLabClipboardText,
  serializeLabClipboard,
  shouldDeferToNativeTextEdit
} from './lab-clipboard';
import type { LayerDraft, RecipeDraft } from './lab-draft';
import { appHotkeys } from './lab-hotkeys';
import { insertAt, MAX_LAYERS } from './lab-layers';
import { remapLayers } from './lab-shared';

export type LabExportTarget = {
  kind: 'lab';
  recipe: RecipeDraft;
  seed: string;
  engineVersion: string;
  title: string;
  canvasWidth: number;
  canvasHeight: number;
};

export type LabDocumentHotkeyHandlers = {
  onSaveRoll: (reroll: boolean) => void;
  enabled: boolean;
  paletteEnabled: boolean;
  paletteOpen: boolean;
  onOpenPalette: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  recipe: RecipeDraft | null;
  seed: string;
  engineVersion: string;
  selectedLayerKey: string | null;
  layerKeys: string[];
  selectedLayerIndex: number;
  exportTarget: LabExportTarget | null;
  exportPending: boolean;
  onExportReady?: (ready: ReadyExport) => void;
  onDuplicateLayer: (index: number) => boolean;
  onPasteLayer: (layer: LayerDraft, afterIndex: number | null) => void;
  onPasteRecipe: (recipe: RecipeDraft) => void;
};

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/**
 * Registers Lab document chords via TanStack Hotkeys (PAT-303).
 * Replaces the hand-rolled Mod+S and composer shortcut listeners.
 */
export function useLabDocumentHotkeys(handlers: LabDocumentHotkeyHandlers) {
  const {
    enabled,
    paletteEnabled,
    paletteOpen,
    onOpenPalette,
    canUndo,
    canRedo,
    onUndo,
    onRedo,
    recipe,
    engineVersion,
    selectedLayerKey,
    layerKeys,
    selectedLayerIndex,
    exportTarget,
    exportPending,
    onExportReady,
    onDuplicateLayer,
    onPasteLayer,
    onPasteRecipe
  } = handlers;

  const saveOptions = { enabled: paletteEnabled && !paletteOpen, preventDefault: true, ignoreInputs: false };
  useHotkey('Mod+Enter', () => handlers.onSaveRoll(false), saveOptions);
  useHotkey('Mod+Shift+Enter', () => handlers.onSaveRoll(true), saveOptions);

  useHotkey(
    appHotkeys['lab.undo'],
    (event) => {
      if (shouldDeferToNativeTextEdit(event.target)) return;
      event.preventDefault();
      if (!canUndo) return;
      onUndo();
    },
    { enabled, preventDefault: false }
  );

  useHotkey(
    appHotkeys['lab.redo'],
    (event) => {
      if (shouldDeferToNativeTextEdit(event.target)) return;
      event.preventDefault();
      if (!canRedo) return;
      onRedo();
    },
    { enabled, preventDefault: false }
  );

  useHotkey(
    appHotkeys['lab.copy'],
    (event) => {
      if (shouldDeferToNativeTextEdit(event.target)) return;
      event.preventDefault();
      if (!recipe) return;
      void copyLabSelection({
        recipe,
        engineVersion,
        selectedLayerKey,
        layerKeys,
        selectedLayerIndex
      });
    },
    { enabled, preventDefault: false }
  );

  // Paste listens to the native `paste` event (which carries clipboardData) so
  // Mod+V never needs a clipboard-read permission prompt.
  useEffect(() => {
    if (!enabled || !recipe) return;
    const currentRecipe = recipe;
    function onPaste(event: ClipboardEvent) {
      handleLabPasteEvent(event, {
        recipe: currentRecipe,
        selectedLayerKey,
        selectedLayerIndex,
        onPasteLayer,
        onPasteRecipe
      });
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [enabled, recipe, selectedLayerKey, selectedLayerIndex, onPasteLayer, onPasteRecipe]);

  useHotkey(
    appHotkeys['lab.duplicateLayer'],
    (event) => {
      event.preventDefault();
      if (!recipe) return;
      if (recipe.layers.length >= MAX_LAYERS) {
        toast.error(`Layer limit reached (${MAX_LAYERS})`);
        return;
      }
      const index = selectedLayerKey === null ? 0 : selectedLayerIndex;
      onDuplicateLayer(index);
    },
    { enabled }
  );

  useHotkey(
    appHotkeys['lab.export'],
    (event) => {
      event.preventDefault();
      if (!exportTarget || exportPending) return;
      const preset = loadExportPreset();
      void downloadExport(exportTarget, preset)
        .then((outcome) => {
          if (outcome.kind === 'ready') {
            onExportReady?.(outcome);
            return;
          }
          if (outcome.kind === 'cancelled') return;
          toastExportSuccess(outcome.filename, preset);
        })
        .catch((error) => {
          toast.error(error instanceof Error ? error.message : 'Could not export.');
        });
    },
    { enabled: enabled && !exportPending }
  );

  useHotkey(
    appHotkeys['lab.palette'],
    (event) => {
      event.preventDefault();
      if (paletteOpen) return;
      onOpenPalette();
    },
    { enabled: paletteEnabled && !paletteOpen }
  );

  useHotkeys([
    {
      hotkey: appHotkeys['lab.paletteSlash'],
      callback: (event) => {
        if (paletteOpen) return;
        if (isEditableTarget(event.target)) return;
        event.preventDefault();
        onOpenPalette();
      },
      options: { enabled: paletteEnabled && !paletteOpen }
    }
  ]);
}

let labClipboardBuffer: string | null = null;

/** Remember the last Lab layer/recipe copied in this session (no clipboard read). */
export function rememberLabClipboard(text: string): void {
  labClipboardBuffer = text;
}

export function clearLabClipboardBuffer(): void {
  labClipboardBuffer = null;
}

export async function copyLabSelection(args: {
  recipe: RecipeDraft;
  engineVersion: string;
  selectedLayerKey: string | null;
  layerKeys: string[];
  selectedLayerIndex: number;
}): Promise<boolean> {
  const { recipe, engineVersion, selectedLayerKey, selectedLayerIndex } = args;
  let text: string;
  let message: string;
  if (selectedLayerKey === null) {
    text = serializeLabClipboard('recipe', engineVersion, recipe);
    message = 'Recipe copied';
  } else {
    const layer = recipe.layers[selectedLayerIndex];
    if (!layer) return false;
    text = serializeLabClipboard('layer', engineVersion, layer);
    message = 'Layer copied';
  }
  rememberLabClipboard(text);
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
    return true;
  } catch {
    toast.error('Could not copy to the clipboard.');
    return false;
  }
}

export type PasteLabClipboardArgs = {
  recipe: RecipeDraft;
  selectedLayerKey: string | null;
  selectedLayerIndex: number;
  onPasteLayer: (layer: LayerDraft, afterIndex: number | null) => void;
  onPasteRecipe: (recipe: RecipeDraft) => void;
};

export type LabPasteEvent = {
  target: EventTarget | null;
  clipboardData: { getData: (format: string) => string } | null;
  preventDefault: () => void;
};

/** Paste layer/recipe text, inserting after the selected row, and report via toast. */
export function pasteLabText(args: PasteLabClipboardArgs & { text: string }): boolean {
  const { recipe, selectedLayerKey, selectedLayerIndex, onPasteLayer, onPasteRecipe, text } = args;
  const parsed = parseLabClipboardText(text, recipe);
  if (!parsed.ok) {
    toast.error(parsed.message);
    return false;
  }

  if (parsed.kind === 'recipe') {
    onPasteRecipe(parsed.recipe);
    toast.success('Recipe pasted');
    return true;
  }

  const blocked = layerPasteBlockedByCap(recipe.layers.length);
  if (blocked) {
    toast.error(blocked);
    return false;
  }

  const afterIndex = selectedLayerKey === null ? null : selectedLayerIndex;
  onPasteLayer(parsed.layer, afterIndex);
  toast.success('Layer pasted');
  return true;
}

/** Handle the native paste event without reading the clipboard API. */
export function handleLabPasteEvent(
  event: LabPasteEvent,
  args: PasteLabClipboardArgs,
  selection?: Selection | null
): boolean {
  if (shouldDeferToNativeTextEdit(event.target, selection)) return false;
  const text = event.clipboardData?.getData('text/plain');
  if (text === undefined) return false;
  event.preventDefault();
  pasteLabText({ ...args, text });
  return true;
}

export async function pasteLabClipboard(args: PasteLabClipboardArgs): Promise<boolean> {
  let text = labClipboardBuffer;
  if (text === null) {
    try {
      text = await navigator.clipboard.readText();
    } catch {
      toast.error(CLIPBOARD_PERMISSION_TOAST);
      return false;
    }
  }
  return pasteLabText({ ...args, text });
}

/** Insert a pasted layer after `afterIndex`, or append when `afterIndex` is null. */
export function insertPastedLayer(
  recipe: RecipeDraft,
  layer: LayerDraft,
  afterIndex: number | null
): RecipeDraft {
  const index = afterIndex === null ? recipe.layers.length : afterIndex + 1;
  return remapLayers(recipe, insertAt(recipe.layers, index, structuredClone(layer)));
}
