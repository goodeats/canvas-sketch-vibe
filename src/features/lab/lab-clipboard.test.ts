import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  layerPasteBlockedByCap,
  parseLabClipboardText,
  serializeLabClipboard,
  shouldDeferToNativeTextEdit
} from './lab-clipboard';
import { blankLayer, blankRecipe } from './lab-draft';
import { MAX_LAYERS } from './lab-layers';

describe('lab clipboard', () => {
  it('serializes and parses a layer envelope', () => {
    const host = blankRecipe();
    const layer = blankLayer();
    layer.name = 'copied';
    const text = serializeLabClipboard('layer', '2.13.0', layer);
    const parsed = parseLabClipboardText(text, host);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.kind, 'layer');
    if (parsed.kind !== 'layer') return;
    assert.equal(parsed.layer.name, 'copied');
    assert.equal(parsed.engineVersion, '2.13.0');
  });

  it('serializes and parses a recipe envelope', () => {
    const recipe = blankRecipe();
    recipe.name = 'piece';
    const text = serializeLabClipboard('recipe', '2.13.0', recipe);
    const parsed = parseLabClipboardText(text, blankRecipe());
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.kind, 'recipe');
    if (parsed.kind !== 'recipe') return;
    assert.equal(parsed.recipe.name, 'piece');
  });

  it('accepts plain recipe JSON without the envelope', () => {
    const recipe = blankRecipe();
    recipe.name = 'plain';
    const parsed = parseLabClipboardText(JSON.stringify(recipe), blankRecipe());
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.kind, 'recipe');
    if (parsed.kind !== 'recipe') return;
    assert.equal(parsed.recipe.name, 'plain');
  });

  it('rejects invalid payloads without guessing a bare layer', () => {
    const host = blankRecipe();
    assert.equal(parseLabClipboardText('not-json', host).ok, false);
    assert.equal(parseLabClipboardText(JSON.stringify({ foo: 1 }), host).ok, false);
    assert.equal(parseLabClipboardText(JSON.stringify(blankLayer()), host).ok, false);
  });

  it('reports the layer cap for paste', () => {
    assert.equal(layerPasteBlockedByCap(MAX_LAYERS), `Layer limit reached (${MAX_LAYERS})`);
    assert.equal(layerPasteBlockedByCap(MAX_LAYERS - 1), null);
  });

  it('defers to native text editing inside fields or with a selection', () => {
    const input = { tagName: 'INPUT', isContentEditable: false } as unknown as EventTarget;
    assert.equal(shouldDeferToNativeTextEdit(input), true);

    const div = { tagName: 'DIV', isContentEditable: false } as unknown as EventTarget;
    assert.equal(shouldDeferToNativeTextEdit(div), false);

    const selection = {
      isCollapsed: false,
      toString: () => 'selected'
    } as unknown as Selection;
    assert.equal(shouldDeferToNativeTextEdit(div, selection), true);
  });
});
