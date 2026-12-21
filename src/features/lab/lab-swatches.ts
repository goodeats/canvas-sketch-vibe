import type { LayerDraft, RecipeDraft } from './lab-draft';

export type SwatchField = 'palette' | 'fill';

/** Lab-only visibility flags for a layer's palette colors and fill `match-stroke` colors. */
export interface LayerSwatchHidden {
  palette: boolean[];
  fill: boolean[];
}

export function blankLayerSwatchHidden(): LayerSwatchHidden {
  return { palette: [], fill: [] };
}

export function cloneLayerSwatchHidden(value: LayerSwatchHidden): LayerSwatchHidden {
  return { palette: [...value.palette], fill: [...value.fill] };
}

/** Grow or shrink a parallel per-layer swatch visibility array to the recipe's layer count. */
export function resizeSwatchHidden(values: LayerSwatchHidden[], count: number): LayerSwatchHidden[] {
  if (values.length === count) return values;
  if (values.length > count) return values.slice(0, count);
  return [...values, ...Array.from({ length: count - values.length }, blankLayerSwatchHidden)];
}

export function setSwatchHiddenField(
  values: LayerSwatchHidden[],
  index: number,
  field: SwatchField,
  hidden: boolean[]
): LayerSwatchHidden[] {
  return values.map((value, itemIndex) => (itemIndex === index ? { ...value, [field]: hidden } : value));
}

/** Pad or trim visibility flags to one flag per swatch (missing flags stay visible). */
export function normalizeSwatchHidden(hidden: boolean[] | undefined, count: number): boolean[] {
  return Array.from({ length: count }, (_, index) => hidden?.[index] === true);
}

export function visibleSwatchCount(hidden: boolean[]): number {
  return hidden.filter((value) => !value).length;
}

/** A hidden swatch can always be shown; a visible one needs another visible swatch to stay active. */
export function canToggleSwatchHidden(hidden: boolean[], index: number): boolean {
  return hidden[index] === true || visibleSwatchCount(hidden) > 1;
}

/** Flip one visibility flag, returning the same array when the last visible swatch would be muted. */
export function toggleSwatchHidden(hidden: boolean[], index: number): boolean[] {
  if (hidden[index] === undefined) return hidden;
  const next = hidden.map((value, itemIndex) => (itemIndex === index ? !value : value));
  return visibleSwatchCount(next) > 0 ? next : hidden;
}

export function addSwatchHidden(hidden: boolean[]): boolean[] {
  return [...hidden, false];
}

export function removeSwatchHidden(hidden: boolean[], index: number): boolean[] {
  return hidden.filter((_, itemIndex) => itemIndex !== index);
}

/** Keep at least one total swatch and at least one visible swatch. */
export function canRemoveSwatch(hidden: boolean[], index: number): boolean {
  if (hidden.length <= 1) return false;
  return hidden[index] === true || visibleSwatchCount(hidden) > 1;
}

function filterColors<T>(colors: readonly T[], hidden: boolean[] | undefined): readonly T[] {
  if (!hidden?.some(Boolean)) return colors;
  const next = colors.filter((_, index) => hidden[index] !== true);
  return next.length > 0 ? next : colors;
}

function filterStackColors(
  list: Array<Record<string, unknown>> | undefined,
  hidden: boolean[] | undefined
): Array<Record<string, unknown>> | undefined {
  if (!Array.isArray(list) || !hidden?.some(Boolean)) return list;
  return list.map((entry) => {
    if (!entry || !Array.isArray(entry.colors)) return entry;
    const colors = filterColors(entry.colors as unknown[], hidden);
    return colors === entry.colors ? entry : { ...entry, colors };
  });
}

/** Omit muted colors from the copy of a layer sent to preview/generation. */
export function filterLayerSwatches(layer: LayerDraft, hidden: LayerSwatchHidden | undefined): LayerDraft {
  if (!hidden) return layer;
  const hidePalette = hidden.palette.some(Boolean);
  const hideFill = hidden.fill.some(Boolean);
  if (!hidePalette && !hideFill) return layer;

  const designs = layer.designs;
  let nextDesigns = designs;

  if (hidePalette) {
    const palette = filterColors(designs.palette, hidden.palette);
    const palettes = filterStackColors(designs.palettes, hidden.palette);
    if (palette !== designs.palette || palettes !== designs.palettes) {
      nextDesigns = {
        ...nextDesigns,
        palette: palette as string[],
        palettes
      };
    }
  }

  if (hideFill) {
    const fillColors = designs.fill.colors;
    const fill = fillColors
      ? { ...designs.fill, colors: filterColors(fillColors, hidden.fill) as string[] }
      : designs.fill;
    const fills = filterStackColors(designs.fills, hidden.fill);
    if (fill !== designs.fill || fills !== designs.fills) {
      nextDesigns = { ...nextDesigns, fill, fills };
    }
  }

  return nextDesigns === designs ? layer : { ...layer, designs: nextDesigns };
}

/** Filter muted swatches out of every layer, keeping the draft untouched. */
export function filterRecipeSwatches(recipe: RecipeDraft, swatchHidden: LayerSwatchHidden[]): RecipeDraft {
  if (swatchHidden.length === 0) return recipe;
  let changed = false;
  const layers = recipe.layers.map((layer, index) => {
    const next = filterLayerSwatches(layer, swatchHidden[index]);
    if (next !== layer) changed = true;
    return next;
  });
  return changed ? { ...recipe, layers } : recipe;
}
