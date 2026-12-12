import { layerPaintedItemCount, parseRecipe, type Recipe } from '@canvas-sketch-vibe/triangle-core';

/**
 * Lab stops drawing the live SVG above this item count. Saving and exporting still work:
 * the server re-validates and renders the PNG. The engine's own budget is 200,000.
 */
export const LAB_LIVE_PREVIEW_ITEM_CEILING = 20_000;

export interface LivePreviewCeiling {
  items: number;
  ceiling: number;
}

/**
 * Summed SVG polygons across layers. Singular fill+stroke layers count one polygon
 * per triangle. Paint lists count each visible paint, so the live-preview ceiling
 * tracks the elements the renderer will emit.
 */
export function recipeItemCount(recipe: Recipe): number {
  return recipe.layers.reduce((total, layer) => total + layerPaintedItemCount(recipe.canvas, layer), 0);
}

/** Summed item count for a recipe that parses, or null when it does not (Zod issues show instead). */
export function estimateRecipeItems(recipe: unknown): number | null {
  try {
    return recipeItemCount(parseRecipe(recipe));
  } catch {
    return null;
  }
}

/** Non-null when a live preview would exceed the Lab ceiling. */
export function livePreviewOverCeiling(items: number | null): LivePreviewCeiling | null {
  return items !== null && items > LAB_LIVE_PREVIEW_ITEM_CEILING
    ? { items, ceiling: LAB_LIVE_PREVIEW_ITEM_CEILING }
    : null;
}
