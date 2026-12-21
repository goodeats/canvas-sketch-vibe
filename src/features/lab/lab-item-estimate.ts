import { layerPaintedItemCount, parseRecipe, type Recipe } from '@canvas-sketch-vibe/triangle-core';

/**
 * Lab draws recipes with up to this many polygons as an inline SVG in the browser.
 * Above it, a debounced server PNG keeps the preview live up to the engine's
 * 200,000-item budget.
 */
export const LAB_INLINE_SVG_ITEM_CEILING = 20_000;

export type LabPreviewKind = 'svg' | 'raster';

/**
 * Summed SVG polygons across layers. Singular fill+stroke layers count one polygon
 * per triangle. Paint lists count each visible paint, so the live-preview threshold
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

/** Inline SVG up to the ceiling; a server-rendered PNG raster above it. */
export function labPreviewKind(items: number | null): LabPreviewKind {
  return items !== null && items > LAB_INLINE_SVG_ITEM_CEILING ? 'raster' : 'svg';
}
