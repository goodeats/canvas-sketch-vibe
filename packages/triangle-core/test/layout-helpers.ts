import { type Recipe, resolveStackedDesigns } from '../src/index.js';

/** True when any layer uses layout style `sierpinski` (engine 2.15.0). */
export function usesSierpinski(recipe: Recipe): boolean {
  return recipe.layers.some((layer) => {
    if (resolveStackedDesigns(layer.designs).layout.style === 'sierpinski') return true;
    return (layer.designs.layouts ?? []).some((entry) => entry.style === 'sierpinski');
  });
}
