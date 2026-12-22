import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { blankLayer, blankRecipe, type RecipeDraft } from './lab-draft';
import {
  addLayer,
  deleteLayer,
  duplicateLayer,
  insertAt,
  MAX_LAYERS,
  mapLayerIssues,
  moveAt,
  moveLayer,
  removeAt,
  resizeHidden,
  toggleHidden,
  visibleRecipe
} from './lab-layers';

function namedRecipe(...names: string[]): RecipeDraft {
  return {
    ...blankRecipe(),
    layers: names.map((name) => ({ ...blankLayer(), name }))
  };
}

function names(recipe: RecipeDraft): (string | undefined)[] {
  return recipe.layers.map((layer) => layer.name);
}

describe('lab layer list helpers', () => {
  it('moveLayer moves a layer to the dropped position without mutating the draft', () => {
    const recipe = namedRecipe('a', 'b', 'c');

    const next = moveLayer(recipe, 0, 2);

    assert.deepEqual(names(next), ['b', 'c', 'a']);
    assert.deepEqual(names(recipe), ['a', 'b', 'c']);
    assert.deepEqual(names(moveLayer(recipe, 2, 0)), ['c', 'a', 'b']);
  });

  it('moveLayer returns the same recipe for no-op and out-of-range moves', () => {
    const recipe = namedRecipe('a', 'b');

    assert.equal(moveLayer(recipe, 0, 0), recipe);
    assert.equal(moveLayer(recipe, -1, 1), recipe);
    assert.equal(moveLayer(recipe, 0, 5), recipe);
  });

  it('duplicateLayer inserts a deep copy right after the original', () => {
    const recipe = namedRecipe('a', 'b', 'c');

    const next = duplicateLayer(recipe, 1);

    assert.deepEqual(names(next), ['a', 'b', 'b', 'c']);
    assert.notEqual(next.layers[1], next.layers[2]);
    assert.deepEqual(next.layers[2], next.layers[1]);
    assert.equal(recipe.layers.length, 3);
  });

  it('duplicateLayer respects the eight-layer cap', () => {
    const recipe = namedRecipe('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h');

    assert.equal(recipe.layers.length, MAX_LAYERS);
    assert.equal(duplicateLayer(recipe, 0), recipe);
  });

  it('deleteLayer removes a layer and keeps at least one', () => {
    const recipe = namedRecipe('a', 'b', 'c');

    assert.deepEqual(names(deleteLayer(recipe, 1)), ['a', 'c']);
    assert.equal(deleteLayer(namedRecipe('only'), 0).layers.length, 1);
    assert.deepEqual(names(deleteLayer(recipe, 9)), ['a', 'b', 'c']);
  });

  it('addLayer appends a blank layer and respects the cap', () => {
    const recipe = namedRecipe('a');

    const next = addLayer(recipe);

    assert.equal(next.layers.length, 2);
    assert.equal(recipe.layers.length, 1);
    assert.equal(addLayer(namedRecipe('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h')).layers.length, MAX_LAYERS);
  });
});

describe('lab parallel array helpers', () => {
  it('moveAt, insertAt, and removeAt keep the same order rules as layers', () => {
    assert.deepEqual(moveAt(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
    assert.deepEqual(moveAt(['a', 'b'], 0, 5), ['a', 'b']);
    assert.deepEqual(insertAt(['a', 'c'], 1, 'b'), ['a', 'b', 'c']);
    assert.deepEqual(removeAt(['a', 'b', 'c'], 1), ['a', 'c']);
  });

  it('resizeHidden grows with visible flags and truncates from the end', () => {
    assert.deepEqual(resizeHidden([], 2), [false, false]);
    assert.deepEqual(resizeHidden([true], 2), [true, false]);
    assert.deepEqual(resizeHidden([true, false, true], 2), [true, false]);
    assert.deepEqual(resizeHidden([true], 1), [true]);
  });

  it('toggleHidden flips one flag and leaves the rest alone', () => {
    assert.deepEqual(toggleHidden([false, false], 1), [false, true]);
    assert.deepEqual(toggleHidden([true, false], 0), [false, false]);
  });
});

describe('visibleRecipe', () => {
  it('filters hidden layers and maps preview indices back to the original layer indices', () => {
    const recipe = namedRecipe('a', 'b', 'c', 'd');

    const { recipe: visible, indexMap } = visibleRecipe(recipe, [false, true, false, true]);

    assert.deepEqual(names(visible), ['a', 'c']);
    assert.deepEqual(indexMap, [0, 2]);
    assert.deepEqual(names(recipe), ['a', 'b', 'c', 'd']);
  });

  it('returns no layers when every layer is hidden', () => {
    const { recipe: visible, indexMap } = visibleRecipe(namedRecipe('a', 'b'), [true, true]);

    assert.equal(visible.layers.length, 0);
    assert.deepEqual(indexMap, []);
  });

  it('treats a missing hidden flag as visible', () => {
    const { recipe: visible, indexMap } = visibleRecipe(namedRecipe('a', 'b'), []);

    assert.deepEqual(names(visible), ['a', 'b']);
    assert.deepEqual(indexMap, [0, 1]);
  });

  it('filters muted swatches using the original layer index before mapping issues', () => {
    const recipe = namedRecipe('a', 'b');
    recipe.layers[0].designs.palette = ['#111111', '#222222'];
    recipe.layers[1].designs.palette = ['#333333', '#444444'];

    const { recipe: visible, indexMap } = visibleRecipe(
      recipe,
      [false, false],
      [
        { palette: [true, false], fill: [] },
        { palette: [false, true], fill: [] }
      ]
    );

    assert.deepEqual(visible.layers[0].designs.palette, ['#222222']);
    assert.deepEqual(visible.layers[1].designs.palette, ['#333333']);
    assert.deepEqual(indexMap, [0, 1]);

    const withHiddenLayer = visibleRecipe(
      recipe,
      [true, false],
      [
        { palette: [true, false], fill: [] },
        { palette: [false, true], fill: [] }
      ]
    );
    assert.deepEqual(withHiddenLayer.recipe.layers[0].designs.palette, ['#333333']);
    assert.deepEqual(withHiddenLayer.indexMap, [1]);
  });
});

describe('mapLayerIssues', () => {
  it('points filtered layer paths at the original layer index', () => {
    const issues = [
      { path: 'layers.0.designs.layout.count', message: 'too small' },
      { path: 'layers.1.opacity', message: 'too high' },
      { path: 'canvas.width', message: 'too small' }
    ];

    const mapped = mapLayerIssues(issues, [1, 3]);

    assert.deepEqual(mapped, [
      { path: 'layers.1.designs.layout.count', message: 'too small' },
      { path: 'layers.3.opacity', message: 'too high' },
      { path: 'canvas.width', message: 'too small' }
    ]);
  });

  it('leaves a path alone when the visible index has no mapping', () => {
    const issue = { path: 'layers.4.name', message: 'bad' };

    assert.deepEqual(mapLayerIssues([issue], [0]), [issue]);
  });
});
