import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { blankRecipe, type RecipeDraft } from './lab-draft';
import {
  addSwatchHidden,
  blankLayerSwatchHidden,
  canRemoveSwatch,
  canToggleSwatchHidden,
  cloneLayerSwatchHidden,
  filterRecipeSwatches,
  normalizeSwatchHidden,
  removeSwatchHidden,
  resizeSwatchHidden,
  setSwatchHiddenField,
  toggleSwatchHidden
} from './lab-swatches';

function swatchRecipe(): RecipeDraft {
  const recipe = blankRecipe();
  recipe.layers[0].designs.palette = ['#111111', '#222222', '#333333'];
  recipe.layers[0].designs.fill = {
    basis: 'match-stroke',
    colors: ['#aa0000', '#00bb00']
  };
  return recipe;
}

describe('lab swatch visibility helpers', () => {
  it('toggles one flag and refuses to mute the last visible swatch', () => {
    const flags = [false, true, false];

    assert.equal(canToggleSwatchHidden(flags, 0), true);
    assert.equal(canToggleSwatchHidden([true, false], 1), false);
    assert.equal(canToggleSwatchHidden([true, false], 0), true);
    assert.deepEqual(toggleSwatchHidden(flags, 0), [true, true, false]);
    assert.deepEqual(toggleSwatchHidden(flags, 1), [false, false, false]);
    assert.deepEqual(toggleSwatchHidden([true, false], 1), [true, false]);
  });

  it('adds and removes flags while keeping at least one visible swatch', () => {
    const flags = [true, false];

    assert.deepEqual(addSwatchHidden(flags), [true, false, false]);
    assert.deepEqual(removeSwatchHidden(flags, 0), [false]);
    assert.deepEqual(removeSwatchHidden(flags, 1), [true]);
    assert.equal(canRemoveSwatch(flags, 0), true);
    assert.equal(canRemoveSwatch(flags, 1), false);
    assert.equal(canRemoveSwatch([false], 0), false);
  });

  it('normalizes missing flags to visible and resizes parallel layer state', () => {
    assert.deepEqual(normalizeSwatchHidden(undefined, 2), [false, false]);
    assert.deepEqual(normalizeSwatchHidden([true], 3), [true, false, false]);
    assert.deepEqual(resizeSwatchHidden([{ palette: [true], fill: [] }], 2), [
      { palette: [true], fill: [] },
      blankLayerSwatchHidden()
    ]);
    assert.deepEqual(resizeSwatchHidden([{ palette: [true], fill: [false] }], 1), [
      { palette: [true], fill: [false] }
    ]);
  });

  it('updates one field on one layer without touching other layers or fields', () => {
    const values = [blankLayerSwatchHidden(), blankLayerSwatchHidden()];
    const next = setSwatchHiddenField(values, 1, 'palette', [true, false]);

    assert.deepEqual(next, [
      { palette: [], fill: [] },
      { palette: [true, false], fill: [] }
    ]);
    assert.deepEqual(values[1], { palette: [], fill: [] });
    const clone = cloneLayerSwatchHidden(next[1]);
    clone.palette[0] = false;
    assert.deepEqual(next[1].palette, [true, false]);
  });
});

describe('filterRecipeSwatches', () => {
  it('omits muted palette and match-stroke colors from the preview copy', () => {
    const recipe = swatchRecipe();
    const filtered = filterRecipeSwatches(recipe, [{ palette: [true, false, false], fill: [false, true] }]);

    assert.deepEqual(filtered.layers[0].designs.palette, ['#222222', '#333333']);
    assert.deepEqual(filtered.layers[0].designs.fill.colors, ['#aa0000']);
    assert.deepEqual(recipe.layers[0].designs.palette, ['#111111', '#222222', '#333333']);
    assert.deepEqual(recipe.layers[0].designs.fill.colors, ['#aa0000', '#00bb00']);
  });

  it('filters stacked palettes and paint fills with the same per-field flags', () => {
    const recipe = swatchRecipe();
    recipe.layers[0].designs.palettes = [{ id: 'base', colors: ['#111111', '#222222', '#333333'] }];
    recipe.layers[0].designs.fills = [{ basis: 'match-stroke', colors: ['#aa0000', '#00bb00'] }];
    const filtered = filterRecipeSwatches(recipe, [{ palette: [false, true, false], fill: [true, false] }]);

    assert.deepEqual(filtered.layers[0].designs.palettes?.[0]?.colors, ['#111111', '#333333']);
    assert.deepEqual(filtered.layers[0].designs.fills?.[0]?.colors, ['#00bb00']);
  });

  it('never produces an empty color list or mutates the source recipe', () => {
    const recipe = swatchRecipe();
    const filtered = filterRecipeSwatches(recipe, [{ palette: [true, true, true], fill: [true, true] }]);

    assert.deepEqual(filtered.layers[0].designs.palette, ['#111111', '#222222', '#333333']);
    assert.deepEqual(filtered.layers[0].designs.fill.colors, ['#aa0000', '#00bb00']);
    assert.notEqual(filtered, recipe);
    assert.notEqual(filtered.layers[0], recipe.layers[0]);
  });
});
