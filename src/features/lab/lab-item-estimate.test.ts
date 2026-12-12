import assert from 'node:assert/strict';
import { parseRecipe } from '@canvas-sketch-vibe/triangle-core';
import { describe, it } from 'vitest';
import { blankRecipe, type RecipeDraft } from './lab-draft';
import {
  estimateRecipeItems,
  LAB_LIVE_PREVIEW_ITEM_CEILING,
  livePreviewOverCeiling,
  recipeItemCount
} from './lab-item-estimate';

function recipeWithLayout(layout: RecipeDraft['layers'][number]['designs']['layout']) {
  const recipe = blankRecipe();
  recipe.layers[0].designs.layout = layout;
  return recipe;
}

describe('lab item estimate', () => {
  it('sums random and grid layer counts', () => {
    const recipe = recipeWithLayout({ style: 'random', count: 25 });
    assert.equal(estimateRecipeItems(recipe), 25);

    recipe.layers[0].designs.layout = { style: 'grid', rows: 4, columns: 5 };
    assert.equal(estimateRecipeItems(recipe), 20);

    recipe.layers.push({
      designs: {
        layout: { style: 'grid', rows: 2, columns: 3 },
        size: { min: 4, max: 12 },
        palette: ['#111827', '#f8fafc'],
        fill: { basis: 'palette-random' }
      }
    });
    assert.equal(estimateRecipeItems(recipe), 26);
  });

  it('counts a tessellate layout from its frame', () => {
    const recipe = recipeWithLayout({ style: 'random', count: 1 });
    recipe.layers[0].designs.layout = { style: 'tessellate', columns: 4 };
    const count = estimateRecipeItems(recipe);
    assert.ok(count !== null);
    assert.ok(count > 0);
    assert.equal(count, estimateRecipeItems(recipe));
  });

  it('returns null when the recipe does not parse', () => {
    assert.equal(estimateRecipeItems({ schemaVersion: 1 }), null);
    assert.equal(estimateRecipeItems('not a recipe'), null);
  });

  it('treats the ceiling as the last drawable count', () => {
    assert.equal(livePreviewOverCeiling(null), null);
    assert.equal(livePreviewOverCeiling(LAB_LIVE_PREVIEW_ITEM_CEILING - 1), null);
    assert.equal(livePreviewOverCeiling(LAB_LIVE_PREVIEW_ITEM_CEILING), null);
    assert.deepEqual(livePreviewOverCeiling(LAB_LIVE_PREVIEW_ITEM_CEILING + 1), {
      items: LAB_LIVE_PREVIEW_ITEM_CEILING + 1,
      ceiling: LAB_LIVE_PREVIEW_ITEM_CEILING
    });
  });

  it('counts each visible paint toward the live-preview ceiling', () => {
    const recipe = recipeWithLayout({ style: 'grid', rows: 100, columns: 100 });
    assert.equal(estimateRecipeItems(recipe), 10_000);
    recipe.layers[0].designs.fill = { basis: 'none' };
    recipe.layers[0].designs.fills = [
      { basis: 'defined', color: '#ff0000' },
      { basis: 'defined', color: '#00ff00', opacity: 0.5 },
      { basis: 'defined', color: '#0000ff', hidden: true }
    ];
    assert.equal(estimateRecipeItems(recipe), 20_000);
    assert.equal(livePreviewOverCeiling(estimateRecipeItems(recipe)), null);
    recipe.layers[0].designs.stroke = { basis: 'none' };
    recipe.layers[0].designs.strokes = [{ basis: 'defined', color: '#ffffff' }];
    assert.equal(estimateRecipeItems(recipe), 30_000);
    assert.deepEqual(livePreviewOverCeiling(estimateRecipeItems(recipe)), {
      items: 30_000,
      ceiling: LAB_LIVE_PREVIEW_ITEM_CEILING
    });
  });

  it('recipeItemCount works on a parsed recipe', () => {
    const recipe = parseRecipe(recipeWithLayout({ style: 'random', count: 7 }));
    assert.equal(recipeItemCount(recipe), 7);
  });
});
