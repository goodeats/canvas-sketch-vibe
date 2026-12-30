import { expect, it } from 'vitest';
import { blankLayer, blankRecipe, parseLabDraft, parseRecipeJson, setImage } from './lab-draft';
import { labEngineConflicts } from './lab-engine-compatibility';
import { addLayer, deleteLayer, duplicateLayer, moveLayer, visibleRecipe } from './lab-layers';
import { authoredEdit, canLink, changeSource, expandedLayers, remapLayers } from './lab-shared';
import { preparePreview } from './use-lab-preview';

it('keeps inherited slots absent across edits, override, reset and JSON reload', () => {
  const recipe = addLayer({ ...blankRecipe(), designs: { palette: ['#abcdef', '#ffffff'] } });
  const layer = recipe.layers[1];
  const view = expandedLayers(recipe)[1];
  expect(view.designs.palette[0]).toBe('#abcdef');
  expect(recipe.layers[0].designs.palette[0]).toBe('#111827');
  expect(authoredEdit(layer, view, { ...view, name: 'edited' })).toEqual({ ...layer, name: 'edited' });
  expect(layer.designs).not.toHaveProperty('palette');
  const override = changeSource(layer, 'palettes', view);
  recipe.designs = { palette: ['#ffffff', '#000000'] };
  expect(override.designs.palette[0]).toBe('#abcdef');
  expect(changeSource(override, 'palettes')).toEqual(layer);
  expect(parseRecipeJson(JSON.stringify(recipe))).toEqual({ ok: true, draft: recipe });
});

it('tracks a linked palette across insert, move, hide and delete without cycles', () => {
  const recipe = addLayer(addLayer(blankRecipe()));
  recipe.layers[1].designs.palette = ['#123456', '#abcdef'];
  recipe.layers[2] = changeSource(recipe.layers[2], 'palettes', recipe.layers[1], 1);
  expect(canLink(recipe, 1, 2, 'palettes')).toBe(false);
  expect(canLink(recipe, 1, 1, 'palettes')).toBe(false);
  const moved = moveLayer(duplicateLayer(recipe, 0), 2, 0);
  expect(moved.layers[3].designs.palette).toEqual({ $ref: { layer: 0 } });
  for (const next of [moved, visibleRecipe(moved, [true]).recipe, deleteLayer(moved, 0)]) {
    expect(parseLabDraft(next).layers.at(-1)?.designs.palette[0]).toBe('#123456');
  }
});

it('preserves a named link when the source is renamed', () => {
  const recipe = addLayer(blankRecipe());
  recipe.layers[0].name = 'Sky';
  Object.assign(recipe.layers[1].designs, { palette: { $ref: { layer: 'Sky' } } });
  const next = remapLayers(recipe, [{ ...recipe.layers[0], name: 'Sea' }, recipe.layers[1]], [0, 1]);
  expect(next.layers[1].designs.palette).toEqual({ $ref: { layer: 0 } });
});

it('prepares the compact shared image for server preview', () => {
  const source = blankLayer();
  setImage(
    source,
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAGUlEQVR4AQXBAQ0AAAzDIJbcv+UeRNJNwgM+/wYAjSzeDQAAAABJRU5ErkJggg=='
  );
  const recipe = addLayer({ ...blankRecipe(), designs: { image: source.designs.image } });
  expect(JSON.parse(JSON.stringify(parseLabDraft(recipe)))).toEqual(recipe);
  expect(labEngineConflicts(recipe).has('2.18.0')).toBe(true);
  expect(preparePreview(JSON.stringify(recipe))).toEqual({ kind: 'server-svg', draft: recipe });
  expect(recipe.layers[1].designs).not.toHaveProperty('image');
});

it('requests a server PNG even for a small textured draft', () => {
  const draft = { ...blankRecipe(), surface: [{ type: 'grain' }] };
  expect(preparePreview(JSON.stringify(draft))).toMatchObject({ kind: 'raster', draft });
});
