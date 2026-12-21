import assert from 'node:assert/strict';
import { afterEach, describe, it, vi } from 'vitest';
import { serializeLabClipboard } from './lab-clipboard';
import { blankLayer, blankRecipe, type LayerDraft } from './lab-draft';
import { MAX_LAYERS } from './lab-layers';
import {
  clearLabClipboardBuffer,
  handleLabPasteEvent,
  pasteLabClipboard,
  pasteLabText,
  rememberLabClipboard
} from './use-lab-document-hotkeys';

function pasteArgs() {
  const recipe = blankRecipe();
  const layers: Array<{ layer: LayerDraft; afterIndex: number | null }> = [];
  const recipes: (typeof recipe)[] = [];
  return {
    recipe,
    layers,
    recipes,
    args: {
      recipe,
      selectedLayerKey: null as string | null,
      selectedLayerIndex: 0,
      onPasteLayer: (layer: LayerDraft, afterIndex: number | null) => {
        layers.push({ layer, afterIndex });
      },
      onPasteRecipe: (next: typeof recipe) => {
        recipes.push(next);
      }
    }
  };
}

const div = { tagName: 'DIV', isContentEditable: false } as unknown as EventTarget;
const input = { tagName: 'INPUT', isContentEditable: false } as unknown as EventTarget;
const collapsed = { isCollapsed: true, toString: () => '' } as unknown as Selection;
const selected = { isCollapsed: false, toString: () => 'hello' } as unknown as Selection;

afterEach(() => {
  clearLabClipboardBuffer();
  vi.unstubAllGlobals();
});

describe('Lab document paste', () => {
  it('handles the native paste event from clipboardData without the clipboard API', () => {
    const { args, layers } = pasteArgs();
    const layer = blankLayer();
    layer.name = 'from-event';
    const text = serializeLabClipboard('layer', '2.13.0', layer);
    const readText = vi.fn(() => Promise.reject(new Error('should not read')));
    vi.stubGlobal('navigator', { clipboard: { readText } });
    let prevented = 0;
    const handled = handleLabPasteEvent(
      {
        target: div,
        clipboardData: { getData: () => text },
        preventDefault: () => {
          prevented += 1;
        }
      },
      { ...args, selectedLayerKey: 'layer-1', selectedLayerIndex: 2 },
      collapsed
    );

    assert.equal(handled, true);
    assert.equal(prevented, 1);
    assert.equal(readText.mock.calls.length, 0);
    assert.equal(layers.length, 1);
    assert.equal(layers[0]?.layer.name, 'from-event');
    assert.equal(layers[0]?.afterIndex, 2);
  });

  it('defers to native text editing inside fields and with a text selection', () => {
    const { args, layers } = pasteArgs();
    const text = serializeLabClipboard('layer', '2.13.0', blankLayer());
    for (const [target, selection] of [
      [input, collapsed],
      [div, selected]
    ] as const) {
      let prevented = 0;
      const handled = handleLabPasteEvent(
        {
          target,
          clipboardData: { getData: () => text },
          preventDefault: () => {
            prevented += 1;
          }
        },
        args,
        selection
      );
      assert.equal(handled, false);
      assert.equal(prevented, 0);
    }
    assert.equal(layers.length, 0);
  });

  it('pastes recipe text and rejects invalid text or a full layer stack', () => {
    const { args, recipes, layers } = pasteArgs();
    const recipe = blankRecipe();
    recipe.name = 'pasted';
    assert.equal(pasteLabText({ ...args, text: JSON.stringify(recipe) }), true);
    assert.equal(recipes[0]?.name, 'pasted');

    assert.equal(pasteLabText({ ...args, text: 'not-json' }), false);
    assert.equal(recipes.length, 1);
    assert.equal(layers.length, 0);

    const full = { ...blankRecipe(), layers: Array.from({ length: MAX_LAYERS }, () => blankLayer()) };
    const fullLayers: LayerDraft[] = [];
    assert.equal(
      pasteLabText({
        ...args,
        recipe: full,
        text: serializeLabClipboard('layer', '2.13.0', blankLayer()),
        onPasteLayer: (layer) => {
          fullLayers.push(layer);
        }
      }),
      false
    );
    assert.equal(fullLayers.length, 0);
  });

  it('menu paste uses the in-session copy buffer before reading the clipboard', async () => {
    const { args, layers } = pasteArgs();
    const layer = blankLayer();
    layer.name = 'buffered';
    rememberLabClipboard(serializeLabClipboard('layer', '2.13.0', layer));
    const readText = vi.fn(() => Promise.reject(new Error('denied')));
    vi.stubGlobal('navigator', { clipboard: { readText } });

    assert.equal(await pasteLabClipboard(args), true);
    assert.equal(readText.mock.calls.length, 0);
    assert.equal(layers[0]?.layer.name, 'buffered');
  });

  it('menu paste falls back to the clipboard when no buffer exists', async () => {
    const { args, layers } = pasteArgs();
    const layer = blankLayer();
    layer.name = 'system-clipboard';
    const readText = vi.fn(() => Promise.resolve(serializeLabClipboard('layer', '2.13.0', layer)));
    vi.stubGlobal('navigator', { clipboard: { readText } });

    assert.equal(await pasteLabClipboard(args), true);
    assert.equal(readText.mock.calls.length, 1);
    assert.equal(layers[0]?.layer.name, 'system-clipboard');
  });

  it('menu paste changes nothing when both the buffer is empty and the read is denied', async () => {
    const { args, layers, recipes } = pasteArgs();
    const readText = vi.fn(() => Promise.reject(new Error('denied')));
    vi.stubGlobal('navigator', { clipboard: { readText } });

    assert.equal(await pasteLabClipboard(args), false);
    assert.equal(readText.mock.calls.length, 1);
    assert.equal(layers.length, 0);
    assert.equal(recipes.length, 0);
  });
});
