import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'vitest';
import {
  activeDesignStackIndex,
  addDesignStackEntry,
  canHideDesignStackEntry,
  canRemoveDesignStackEntry,
  ensureDesignStack,
  getDesignStack,
  layerStackSnapshot,
  moveDesignStackEntry,
  removeDesignStackEntry,
  toggleDesignStackHidden
} from './lab-design-stacks';
import { asDraft, blankLayer, blankRecipe } from './lab-draft';
import { duplicateLayer } from './lab-layers';

const fixtures = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../packages/triangle-core/fixtures/recipes/v1'
);

describe('lab design stacks', () => {
  it('promotes a singular fill into a paint list and keeps fill as none', () => {
    const layer = blankLayer();
    layer.designs.fill = { basis: 'defined', color: '#112233' };

    ensureDesignStack(layer, 'fills');

    assert.equal(layer.designs.fill.basis, 'none');
    assert.equal(getDesignStack(layer, 'fills')?.length, 1);
    assert.equal(getDesignStack(layer, 'fills')?.[0]?.basis, 'defined');
    assert.equal(getDesignStack(layer, 'fills')?.[0]?.color, '#112233');
  });

  it('adds, hides, reorders, and removes stack entries for layouts', () => {
    const layer = blankLayer();
    ensureDesignStack(layer, 'layouts');
    const second = addDesignStackEntry(layer, 'layouts');
    assert.equal(second, 1);
    assert.equal(getDesignStack(layer, 'layouts')?.length, 2);

    assert.equal(toggleDesignStackHidden(layer, 'layouts', 1), true);
    assert.equal(activeDesignStackIndex(layer, 'layouts'), 0);

    assert.equal(moveDesignStackEntry(layer, 'layouts', 0, 1), true);
    assert.equal(activeDesignStackIndex(layer, 'layouts'), 1);

    assert.equal(canRemoveDesignStackEntry(layer, 'layouts'), true);
    assert.equal(removeDesignStackEntry(layer, 'layouts', 0), true);
    assert.equal(getDesignStack(layer, 'layouts')?.length, 1);
    assert.equal(canHideDesignStackEntry(layer, 'layouts', 0), false);
    assert.equal(toggleDesignStackHidden(layer, 'layouts', 0), false);
  });

  it('preserves full stacks including hidden entries when duplicating a layer', () => {
    const recipe = asDraft(JSON.parse(readFileSync(join(fixtures, 'design-stack.json'), 'utf8')));
    const before = layerStackSnapshot(recipe.layers[0]);
    assert.ok(before.layouts && before.layouts.length >= 3);
    assert.ok(before.layouts.some((entry) => entry.hidden === true));

    const next = duplicateLayer(recipe, 0);
    assert.equal(next.layers.length, 2);
    assert.deepEqual(layerStackSnapshot(next.layers[1]), before);
    assert.notEqual(next.layers[0], next.layers[1]);
  });

  it('hydrates paint-stack and design-stack presets with every stacked entry', () => {
    const paint = asDraft(JSON.parse(readFileSync(join(fixtures, 'paint-stack.json'), 'utf8')));
    const design = asDraft(JSON.parse(readFileSync(join(fixtures, 'design-stack.json'), 'utf8')));

    assert.equal(getDesignStack(paint.layers[0], 'fills')?.length, 3);
    assert.equal(getDesignStack(paint.layers[0], 'fills')?.filter((e) => e.hidden).length, 1);
    assert.equal(getDesignStack(paint.layers[0], 'strokes')?.length, 2);

    assert.equal(getDesignStack(design.layers[0], 'layouts')?.length, 3);
    assert.equal(getDesignStack(design.layers[0], 'sizes')?.length, 2);
    assert.equal(getDesignStack(design.layers[0], 'palettes')?.length, 2);
    assert.equal(getDesignStack(design.layers[0], 'rotates')?.length, 2);
    assert.equal(activeDesignStackIndex(design.layers[0], 'layouts'), 2);
  });

  it('keeps a blank recipe editable without inventing optional image stacks', () => {
    const recipe = blankRecipe();
    assert.equal(getDesignStack(recipe.layers[0], 'images'), undefined);
    assert.equal(getDesignStack(recipe.layers[0], 'tones'), undefined);
    assert.equal(getDesignStack(recipe.layers[0], 'placements'), undefined);
  });
});
