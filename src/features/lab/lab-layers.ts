import type { LabIssue } from '@shared/rolls/lab';
import { blankLayer, type LayerDraft, type RecipeDraft } from './lab-draft';
import { expandedLayers, remapLayers } from './lab-shared';
import { filterLayerSwatches, type LayerSwatchHidden } from './lab-swatches';

/** recipeV1 allows at least one layer and at most eight. */
export const MIN_LAYERS = 1;
export const MAX_LAYERS = 8;

/** Move an item to another index, returning the same array when the move is a no-op. */
export function moveAt<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= items.length || to < 0 || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function insertAt<T>(items: T[], index: number, item: T): T[] {
  return [...items.slice(0, index), item, ...items.slice(index)];
}

export function removeAt<T>(items: T[], index: number): T[] {
  return items.filter((_, itemIndex) => itemIndex !== index);
}

/** Grow or shrink a parallel array (keys, hidden flags) to the recipe's layer count. */
export function resizeHidden(hidden: boolean[], count: number): boolean[] {
  if (hidden.length === count) return hidden;
  if (hidden.length > count) return hidden.slice(0, count);
  return [...hidden, ...Array.from({ length: count - hidden.length }, () => false)];
}

export function toggleHidden(hidden: boolean[], index: number): boolean[] {
  return hidden.map((value, itemIndex) => (itemIndex === index ? !value : value));
}

/** Reorder layers without mutating the draft. Invalid or no-op moves return the same recipe. */
export function moveLayer(recipe: RecipeDraft, from: number, to: number): RecipeDraft {
  const layers = moveAt(recipe.layers, from, to);
  return layers === recipe.layers ? recipe : remapLayers(recipe, layers);
}

/** Copy a layer and insert it right after the original. Returns the same recipe at the cap. */
export function duplicateLayer(recipe: RecipeDraft, index: number): RecipeDraft {
  const layer = recipe.layers[index];
  if (!layer || recipe.layers.length >= MAX_LAYERS) return recipe;
  return remapLayers(recipe, insertAt(recipe.layers, index + 1, structuredClone(layer)));
}

/** Remove a layer. Returns the same recipe when the last layer would be removed. */
export function deleteLayer(recipe: RecipeDraft, index: number): RecipeDraft {
  if (recipe.layers.length <= MIN_LAYERS || !recipe.layers[index]) return recipe;
  return remapLayers(recipe, removeAt(recipe.layers, index));
}

/** Append a blank layer. Returns the same recipe at the cap. */
export function addLayer(recipe: RecipeDraft): RecipeDraft {
  if (recipe.layers.length >= MAX_LAYERS) return recipe;
  const layer = blankLayer();
  for (const key of Object.keys(layer.designs)) {
    if (recipe.designs && (key in recipe.designs || `${key}s` in recipe.designs))
      Reflect.deleteProperty(layer.designs, key);
  }
  return { ...recipe, layers: [...recipe.layers, layer] };
}

export interface VisibleRecipe {
  recipe: RecipeDraft;
  /** `indexMap[visibleIndex]` is the original layer index shown in the full recipe. */
  indexMap: number[];
}

/** Filter hidden layers and muted swatches out for previewing, keeping a map back to the full recipe. */
export function visibleRecipe(
  recipe: RecipeDraft,
  hidden: boolean[],
  swatchHidden: LayerSwatchHidden[] = []
): VisibleRecipe {
  const indexMap: number[] = [];
  const layers = recipe.layers.filter((_layer, index) => {
    if (hidden[index] === true) return false;
    indexMap.push(index);
    return true;
  });
  const visible = remapLayers(recipe, layers, indexMap);
  let expanded: LayerDraft[] | undefined;
  visible.layers = visible.layers.map((layer, i) => {
    const muted = swatchHidden[indexMap[i]];
    if (!muted?.palette.some(Boolean) && !muted?.fill.some(Boolean)) return layer;
    expanded ??= expandedLayers(visible);
    return filterLayerSwatches(expanded[i], muted);
  });
  return { recipe: visible, indexMap };
}

/** Point issues from the filtered preview (`layers.N...`) back at the original layer index. */
export function mapLayerIssues(issues: LabIssue[], indexMap: number[]): LabIssue[] {
  return issues.map((issue) => {
    const match = /^layers\.(\d+)(.*)$/.exec(issue.path);
    if (!match) return issue;
    const original = indexMap[Number(match[1])];
    if (original === undefined) return issue;
    return { ...issue, path: `layers.${original}${match[2]}` };
  });
}
