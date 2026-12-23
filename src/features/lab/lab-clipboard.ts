import type { LayerDraft, RecipeDraft } from './lab-draft';
import { parseLabDraft, parseRecipeJson } from './lab-draft';
import { MAX_LAYERS } from './lab-layers';

export const LAB_CLIPBOARD_MARKER = 'lab-clipboard';
export const LAB_CLIPBOARD_VERSION = 1 as const;

export type LabClipboardKind = 'layer' | 'recipe';

export type LabClipboardEnvelope = {
  traingles: typeof LAB_CLIPBOARD_MARKER;
  version: typeof LAB_CLIPBOARD_VERSION;
  kind: LabClipboardKind;
  engineVersion: string;
  payload: LayerDraft | RecipeDraft;
};

export type LabClipboardParseResult =
  | { ok: true; kind: 'layer'; layer: LayerDraft; engineVersion: string }
  | { ok: true; kind: 'recipe'; recipe: RecipeDraft; engineVersion: string }
  | { ok: false; message: string };

function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const element = target as { isContentEditable?: boolean; tagName?: string };
  if (element.isContentEditable) return true;
  const tag = element.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/** Native text editing should win for copy/paste/undo when focus is in a field or text is selected. */
export function shouldDeferToNativeTextEdit(
  target: EventTarget | null,
  selection?: Selection | null
): boolean {
  if (isEditableElement(target)) return true;
  const active = selection ?? (typeof window !== 'undefined' ? window.getSelection() : null);
  if (active && !active.isCollapsed && (active.toString?.().length ?? 0) > 0) return true;
  return false;
}

export function serializeLabClipboard(
  kind: LabClipboardKind,
  engineVersion: string,
  payload: LayerDraft | RecipeDraft
): string {
  const envelope: LabClipboardEnvelope = {
    traingles: LAB_CLIPBOARD_MARKER,
    version: LAB_CLIPBOARD_VERSION,
    kind,
    engineVersion,
    payload
  };
  return `${JSON.stringify(envelope, null, 2)}\n`;
}

function isEnvelope(value: unknown): value is LabClipboardEnvelope {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    record.traingles === LAB_CLIPBOARD_MARKER &&
    record.version === LAB_CLIPBOARD_VERSION &&
    (record.kind === 'layer' || record.kind === 'recipe') &&
    typeof record.engineVersion === 'string' &&
    record.payload !== undefined
  );
}

function validateLayerPayload(layer: unknown, host: RecipeDraft): LabClipboardParseResult {
  if (typeof layer !== 'object' || layer === null || Array.isArray(layer)) {
    return { ok: false, message: 'Clipboard layer is invalid.' };
  }
  const candidate: RecipeDraft = {
    ...host,
    layers: [...host.layers, layer as LayerDraft]
  };
  try {
    parseLabDraft(candidate);
    return {
      ok: true,
      kind: 'layer',
      layer: structuredClone(layer as LayerDraft),
      engineVersion: ''
    };
  } catch (caught) {
    return {
      ok: false,
      message: caught instanceof Error ? caught.message : 'Clipboard layer is invalid.'
    };
  }
}

/**
 * Parse clipboard text: our versioned envelope, or plain recipe JSON.
 * Bare layer objects are rejected (paste those via the recipe JSON pane).
 */
export function parseLabClipboardText(text: string, hostRecipe: RecipeDraft): LabClipboardParseResult {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, message: 'Clipboard is empty.' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, message: 'Clipboard is not valid JSON.' };
  }

  if (isEnvelope(parsed)) {
    if (parsed.kind === 'recipe') {
      const json = parseRecipeJson(JSON.stringify(parsed.payload));
      if (!json.ok) return { ok: false, message: json.message };
      try {
        parseLabDraft(json.draft);
        return {
          ok: true,
          kind: 'recipe',
          recipe: json.draft,
          engineVersion: parsed.engineVersion
        };
      } catch (caught) {
        return {
          ok: false,
          message: caught instanceof Error ? caught.message : 'Clipboard recipe is invalid.'
        };
      }
    }

    const layerResult = validateLayerPayload(parsed.payload, hostRecipe);
    if (!layerResult.ok) return layerResult;
    return { ...layerResult, engineVersion: parsed.engineVersion };
  }

  const json = parseRecipeJson(trimmed);
  if (!json.ok) return { ok: false, message: json.message };
  try {
    parseLabDraft(json.draft);
    return { ok: true, kind: 'recipe', recipe: json.draft, engineVersion: '' };
  } catch (caught) {
    return {
      ok: false,
      message: caught instanceof Error ? caught.message : 'Clipboard recipe is invalid.'
    };
  }
}

export function layerPasteBlockedByCap(layerCount: number): string | null {
  if (layerCount >= MAX_LAYERS) return `Layer limit reached (${MAX_LAYERS})`;
  return null;
}

export const CLIPBOARD_PERMISSION_TOAST =
  'Allow clipboard access to paste, or paste the JSON into the recipe JSON pane.';
