/**
 * One stacked paint on a triangle (engine 2.11.0). Fills have a null stroke;
 * strokes have a null fill. Opacity is omitted when it is 1.
 */
export interface ScenePaint {
  fill: string | null;
  stroke: string | null;
  lineWidth: number;
  opacity?: number;
}

/** Generated output. Shape changes follow the `versioning` skill (sceneVersion). */
type Template = import('zod').infer<typeof import('./recipe/schema-layout.js').templateDesign>;
export interface SceneItem {
  shape: Template['shape'];
  params?: Exclude<Template, { shape: 'triangle' }>['params'];
  layer: number;
  /**
   * Stable item id (engine 2.2.0+). Format `${seed}:L${layer}:I${index}` where
   * `index` is the generation slot in that layer (layout loop index; skipped
   * placement slots are omitted). Optional so historical scenes stay valid.
   */
  id?: string;
  /** Center (circumcenter) in canvas pixels. */
  x: number;
  y: number;
  /** Side length in pixels, already reduced so the stroke fits. */
  size: number;
  /** Degrees clockwise from pointing up. */
  rotation: number;
  fill: string | null;
  stroke: string | null;
  lineWidth: number;
  /**
   * Stacked paints, bottom to top (engine 2.11.0). Absent when the layer uses
   * the singular fill and stroke slots. SVG draws these polygons instead of the
   * singular pair. `fill`, `stroke`, and `lineWidth` still mirror the topmost
   * visible fill and stroke.
   */
  paints?: ScenePaint[];
}

/** Traits that `recipe.base.lock` can pin from a previous scene (engine 2.2.0). */
export type LockTrait = 'position' | 'size' | 'rotation' | 'fill' | 'stroke' | 'line';

/**
 * Deterministic scene item id for engine 2.2.0+.
 * Matching a base scene across seeds uses the `L${layer}:I${index}` suffix.
 */
export function sceneItemId(seed: string, layer: number, index: number): string {
  return `${seed}:L${layer}:I${index}`;
}

/** Layer+index key used to match base items when seeds differ. */
export function sceneItemSlotKey(layer: number, index: number): string {
  return `L${layer}:I${index}`;
}

/** Parse `sceneItemId` output. Returns null when the string is not in that form. */
export function parseSceneItemId(
  id: string
): { seed: string; layer: number; index: number; slotKey: string } | null {
  const match = /^(.*):L(\d+):I(\d+)$/.exec(id);
  if (!match) return null;
  const layer = Number(match[2]);
  const index = Number(match[3]);
  return { seed: match[1]!, layer, index, slotKey: sceneItemSlotKey(layer, index) };
}

export type SceneBlend = 'normal' | 'multiply' | 'screen';

/** Present when the recipe has more than one layer or any non-default opacity/blend. */
export interface SceneLayer {
  /** Canvas-relative SVG/PNG clip, independent of the layout frame. */
  region?: import('./recipe/parse-recipe.js').RecipeLayer['region'];
  index: number;
  name?: string;
  opacity: number;
  blend: SceneBlend;
  /**
   * Optional canvas-pixel clip rectangle (engine 2.8.0+). Present on framed
   * tessellate layers so SVG renderers can clip overhanging lattice tiles to
   * the layer frame. Omitted for every other layout and for unframed tessellate.
   */
  clip?: { x: number; y: number; width: number; height: number };
}

export interface Scene {
  surface?: import('./recipe/schema-v1.js').RecipeV1['surface'];
  surfacePalette?: string[];
  sceneVersion: number;
  engineVersion: string;
  schemaVersion: number;
  seed: string;
  canvas: { width: number; height: number; background: string };
  layers?: SceneLayer[];
  items: SceneItem[];
}
