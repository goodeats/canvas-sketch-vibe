import { z } from 'zod';
import { decodePngDataUri, PNG_DATA_URI_PREFIX } from '../image/png-data-uri.js';
import { CURRENT_SCHEMA_VERSION, ENGINE_VERSION } from '../version.js';
import {
  resolveStackedDesigns,
  SINGLE_VALUED_DESIGN_LIST_KEYS,
  type SingleValuedDesignListKey
} from './schema-design-lists.js';
import { asPaletteEntries, paletteHasWeightedEntries } from './schema-palette.js';
import { type RecipeV1, recipeV1 } from './schema-v1.js';
import { expandDesigns, hasSharedDesigns, preserveSource } from './shared-designs.js';

export {
  DESIGN_LIST_LIMIT,
  layerUsesDesignLists,
  resolveStackedDesigns,
  SINGLE_VALUED_DESIGN_LIST_KEYS,
  stripDesignListMeta,
  topmostVisibleEntry
} from './schema-design-lists.js';
export {
  asPaletteEntries,
  normalizePaletteEntries,
  type PaletteEntry,
  paletteColors,
  paletteEntry,
  paletteEntryColors,
  paletteHasWeightedEntries,
  pickWeightedPaletteColor,
  type WeightedPaletteEntry,
  weightedPaletteEntry
} from './schema-palette.js';

/** Engines before this SemVer enforced the PAT-76 base64-character cap. */
export const PNG_DECODED_LIMIT_ENGINE = '2.3.0';
/** Frozen PAT-76 limit still used by engines 1.4.0–2.2.0. */
export const LEGACY_MAX_PNG_BASE64_CHARS = 512 * 1024;

export type Recipe = RecipeV1;
export type RecipeLayer = Recipe['layers'][number];
export type RecipeDesigns = RecipeLayer['designs'];
export type FillDesign = RecipeDesigns['fill'];
export type ColorDesign = RecipeDesigns['stroke'];

export class RecipeError extends Error {
  readonly issues: z.core.$ZodIssue[];

  constructor(message: string, issues: z.core.$ZodIssue[] = []) {
    super(message);
    this.name = 'RecipeError';
    this.issues = issues;
  }
}

/** Sum of triangles a recipe will generate. Enforced for engine 1.2.0+ / new art, not at parse time. */
export const ITEM_BUDGET = 200_000;

/** Width and height in canvas pixels of the rectangle a layer's layout fills (omitted frame = canvas). */
function layerFrameSize(canvas: Recipe['canvas'], layer: RecipeLayer): { width: number; height: number } {
  const frame = layer.frame;
  if (frame === undefined) return { width: canvas.width, height: canvas.height };
  if (frame.format === 'pixel') return { width: frame.width, height: frame.height };
  return { width: (frame.width / 100) * canvas.width, height: (frame.height / 100) * canvas.height };
}

/**
 * Axis-aligned coverage size for a tessellate lattice at `angleDegrees`.
 * Angle 0 is the layer frame; a non-zero angle uses the AABB of the frame
 * rotated about its centre (same arithmetic as engine 2.9.0).
 */
export function tessellateCoverageSize(
  frame: { width: number; height: number },
  angleDegrees = 0
): { width: number; height: number } {
  const angle = ((angleDegrees % 360) + 360) % 360;
  if (angle === 0) return { width: frame.width, height: frame.height };
  const rad = (angle * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  return {
    width: frame.width * cos + frame.height * sin,
    height: frame.width * sin + frame.height * cos
  };
}

/** `(colSteps + 1) × rows` with the same arithmetic as the tessellate engine, so validation and output agree. */
export function tessellateItemCount(
  frame: { width: number; height: number },
  columns: number,
  angleDegrees = 0
): number {
  const side = (2 * frame.width) / columns;
  const rowHeight = (side * Math.sqrt(3)) / 2;
  const angle = ((angleDegrees % 360) + 360) % 360;
  if (angle === 0) {
    return (columns + 1) * Math.ceil(frame.height / rowHeight);
  }
  const coverage = tessellateCoverageSize(frame, angle);
  const colSteps = Math.ceil(coverage.width / (side / 2) - 1e-12);
  const rows = Math.ceil(coverage.height / rowHeight - 1e-12);
  return (colSteps + 1) * rows;
}

/** `3^depth` leaf triangles for a classic Sierpinski gasket (engine 2.15.0). Depth 0 is 1. */
export function sierpinskiItemCount(depth: number): number {
  let count = 1;
  for (let step = 0; step < depth; step += 1) count *= 3;
  return count;
}

export function layerItemCount(canvas: Recipe['canvas'], layer: RecipeLayer): number {
  const layout = resolveStackedDesigns(layer.designs).layout;
  switch (layout.style) {
    case 'grid':
      return layout.rows * layout.columns;
    case 'flow':
    case 'random':
      return layout.count;
    case 'tessellate':
      return tessellateItemCount(
        layerFrameSize(canvas, layer),
        layout.columns,
        tessellateAngleDegrees(layout.angle) + layerTransformRotateDegrees(layer.transform?.rotate)
      );
    case 'sierpinski':
      return sierpinskiItemCount(layout.depth);
  }
}

/** True for 1.2.0 and later. Historical 1.0.0 / 1.1.0 pins keep grids up to 1000×1000. */
export function engineAppliesItemBudget(engineVersion: string): boolean {
  const [major, minor] = engineVersion.split('.').map(Number);
  return (major ?? 0) > 1 || ((major ?? 0) === 1 && (minor ?? 0) >= 2);
}

/** True for 2.3.0 and later (decoded-byte PNG cap). Older pins keep the base64-character cap. */
export function engineUsesDecodedPngLimit(engineVersion: string): boolean {
  const [major, minor] = engineVersion.split('.').map(Number);
  return (major ?? 0) > 2 || ((major ?? 0) === 2 && (minor ?? 0) >= 3);
}

/** First engine pin that understands `designs.fields` (PAT-168). */
export const FIELDS_ENGINE_VERSION = '2.5.0';

/** First engine pin that understands structured-layout `jitter` (PAT-194). */
export const STRUCTURED_LAYOUT_ENGINE_VERSION = '2.6.0';

/** First engine pin that understands tessellate `layout.angle` (PAT-124). */
export const TESSELLATE_ANGLE_ENGINE_VERSION = '2.9.0';

/** First engine pin that understands `layers[].transform.rotate` (PAT-251). */
export const LAYER_TRANSFORM_ROTATE_ENGINE_VERSION = '2.10.0';

/** First engine pin that understands `designs.fills` / `designs.strokes` (PAT-262). */
export const PAINT_LIST_ENGINE_VERSION = '2.11.0';

/** First engine pin that understands stackable single-valued design lists (PAT-264). */
export const DESIGN_LIST_ENGINE_VERSION = '2.12.0';

/** First engine pin that understands weighted `{ color, weight }` palette entries (PAT-90). */
export const WEIGHTED_PALETTE_ENGINE_VERSION = '2.13.0';

/** First engine pin that understands easing on wave fields (PAT-195). */
const WAVE_EASING_ENGINE_VERSION = '2.14.0';

/** First engine pin that understands layout style `sierpinski` (PAT-227). */
export const SIERPINSKI_ENGINE_VERSION = '2.15.0';

/** True when the layer opts into stackable fills and/or strokes. */
export function layerUsesPaintLists(layer: RecipeLayer): boolean {
  return layer.designs.fills !== undefined || layer.designs.strokes !== undefined;
}

/** True when singular `palette` or any `palettes[].colors` has a `{ color, weight }` entry. */
export function layerUsesWeightedPalettes(layer: RecipeLayer): boolean {
  if (paletteHasWeightedEntries(layer.designs.palette)) return true;
  return (layer.designs.palettes ?? []).some((entry) => paletteHasWeightedEntries(entry.colors));
}

function paintDraws(paint: { hidden?: boolean; basis: string }): boolean {
  return paint.hidden !== true && paint.basis !== 'none';
}

/**
 * SVG polygons one triangle will emit. A layer that still uses the singular
 * fill and stroke slots stays at 1 (one polygon carries both). Each visible
 * list paint adds a polygon; hidden paints and `basis: "none"` do not.
 * All-hidden lists still count 1 so a layout cannot dodge the triangle cap.
 */
export function layerPaintPolygonsPerItem(layer: RecipeLayer): number {
  if (!layerUsesPaintLists(layer)) return 1;
  const { fill, fills, stroke, strokes } = layer.designs;
  let count = 0;
  if (fills !== undefined) count += fills.filter(paintDraws).length;
  else if (fill.basis !== 'none') count += 1;
  if (strokes !== undefined) count += strokes.filter(paintDraws).length;
  else if (stroke.basis !== 'none') count += 1;
  return Math.max(count, 1);
}

/** Triangle slots times visible paint polygons. Singular layers match {@link layerItemCount}. */
export function layerPaintedItemCount(canvas: Recipe['canvas'], layer: RecipeLayer): number {
  return layerItemCount(canvas, layer) * layerPaintPolygonsPerItem(layer);
}

const compassAngleDegrees: Record<string, number> = {
  N: 0,
  NE: 45,
  E: 90,
  SE: 135,
  S: 180,
  SW: 225,
  W: 270,
  NW: 315
};

/** Degrees clockwise from up for a tessellate `angle` (number or compass). */
export function tessellateAngleDegrees(angle: number | string | undefined): number {
  if (angle === undefined) return 0;
  if (typeof angle === 'number') return angle;
  return compassAngleDegrees[angle] ?? 0;
}

/** Degrees clockwise from up for `layers[].transform.rotate` (number or compass). */
export function layerTransformRotateDegrees(rotate: number | string | undefined): number {
  if (rotate === undefined) return 0;
  if (typeof rotate === 'number') return rotate;
  return compassAngleDegrees[rotate] ?? 0;
}

function parseEngineSemver(value: string): [number, number, number] | undefined {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value);
  if (match === null) return undefined;
  const [, major, minor, patch] = match;
  if (major === undefined || minor === undefined || patch === undefined) return undefined;
  return [Number(major), Number(minor), Number(patch)];
}

/** Exact-pin SemVer comparison. An unrecognised pin is never "at least" a release. */
export function engineVersionAtLeast(engineVersion: string, minimum: string): boolean {
  const version = parseEngineSemver(engineVersion);
  const floor = parseEngineSemver(minimum);
  if (version === undefined || floor === undefined) return false;
  for (let index = 0; index < 3; index += 1) {
    const left = version[index] ?? 0;
    const right = floor[index] ?? 0;
    if (left !== right) return left > right;
  }
  return true;
}

/** True for 2.5.0 and later. Older pins reject `designs.fields` even though the schema accepts it. */
export function engineSupportsFields(engineVersion: string): boolean {
  return engineVersionAtLeast(engineVersion, FIELDS_ENGINE_VERSION);
}

/** True for 2.6.0 and later. Older pins reject structured-layout jitter. */
export function engineSupportsStructuredLayouts(engineVersion: string): boolean {
  return engineVersionAtLeast(engineVersion, STRUCTURED_LAYOUT_ENGINE_VERSION);
}

/** True for 2.9.0 and later. Older pins reject tessellate `layout.angle`. */
export function engineSupportsTessellateAngle(engineVersion: string): boolean {
  return engineVersionAtLeast(engineVersion, TESSELLATE_ANGLE_ENGINE_VERSION);
}

/** True for 2.10.0 and later. Older pins reject `layers[].transform.rotate`. */
export function engineSupportsLayerTransformRotate(engineVersion: string): boolean {
  return engineVersionAtLeast(engineVersion, LAYER_TRANSFORM_ROTATE_ENGINE_VERSION);
}

/** True for 2.11.0 and later. Older pins reject `designs.fills` and `designs.strokes`. */
export function engineSupportsPaintLists(engineVersion: string): boolean {
  return engineVersionAtLeast(engineVersion, PAINT_LIST_ENGINE_VERSION);
}

/** True for 2.12.0 and later. Older pins reject single-valued design lists. */
export function engineSupportsDesignLists(engineVersion: string): boolean {
  return engineVersionAtLeast(engineVersion, DESIGN_LIST_ENGINE_VERSION);
}

/** True for 2.13.0 and later. Older pins reject `{ color, weight }` palette entries. */
export function engineSupportsWeightedPalettes(engineVersion: string): boolean {
  return engineVersionAtLeast(engineVersion, WEIGHTED_PALETTE_ENGINE_VERSION);
}

export function assertItemBudget(recipe: Recipe): void {
  let total = 0;
  for (const [index, layer] of recipe.layers.entries()) {
    total += layerPaintedItemCount(recipe.canvas, layer);
    if (total > ITEM_BUDGET) {
      const message = `item count across layers exceeds ${ITEM_BUDGET} at layer ${index}`;
      throw new RecipeError(message, [
        { code: 'custom', path: ['layers', index], message } as z.core.$ZodIssue
      ]);
    }
  }
}

function checkItemBudget(recipe: Recipe, _engineVersion: string): void {
  assertItemBudget(recipe);
}

/**
 * When a revision is pinned below {@link PNG_DECODED_LIMIT_ENGINE}, reject PNGs that
 * exceed the frozen base64-character cap with an upgrade hint. Never silently re-pins.
 */
function checkPngLegacyLimits(recipe: Recipe, engineVersion: string): void {
  for (const [index, layer] of recipe.layers.entries()) {
    const uris: Array<{ uri: string; path: readonly (string | number)[] }> = [];
    if (layer.designs.image?.source.uri !== undefined) {
      uris.push({
        uri: layer.designs.image.source.uri,
        path: ['layers', index, 'designs', 'image', 'source', 'uri']
      });
    }
    for (const [imageIndex, entry] of (layer.designs.images ?? []).entries()) {
      uris.push({
        uri: entry.source.uri,
        path: ['layers', index, 'designs', 'images', imageIndex, 'source', 'uri']
      });
    }
    for (const { uri, path } of uris) {
      if (!uri.startsWith(PNG_DATA_URI_PREFIX)) continue;
      const payload = uri.slice(PNG_DATA_URI_PREFIX.length);
      if (payload.length <= LEGACY_MAX_PNG_BASE64_CHARS) continue;
      const message = `engine ${engineVersion} caps PNG data URIs at ${LEGACY_MAX_PNG_BASE64_CHARS} base64 characters (got ${payload.length}); upgrade explicitly to engine ${ENGINE_VERSION} or later for the ${LEGACY_MAX_PNG_BASE64_CHARS}-byte decoded limit`;
      throw new RecipeError(message, [{ code: 'custom', path: [...path], message } as z.core.$ZodIssue]);
    }
  }
}

/** Reject `designs.fields` on a pin that predates engine 2.5.0. */
function checkFields(recipe: Recipe, engineVersion: string): void {
  for (const [index, layer] of recipe.layers.entries()) {
    if (layer.designs.fields === undefined) continue;
    const path = ['layers', index, 'designs', 'fields'] as const;
    const message = `layers[${index}].designs.fields requires engine 2.5.0 or later; engine ${engineVersion} does not support fields`;
    throw new RecipeError(message, [{ code: 'custom', path: [...path], message } as z.core.$ZodIssue]);
  }
}

function checkWaveEasing(recipe: Recipe, engineVersion: string): void {
  for (const [layerIndex, layer] of recipe.layers.entries()) {
    for (const [fieldIndex, field] of (layer.designs.fields ?? []).entries()) {
      if (field.type !== 'wave' || field.easing === undefined) continue;
      const path = ['layers', layerIndex, 'designs', 'fields', fieldIndex, 'easing'];
      const message = `layers[${layerIndex}].designs.fields[${fieldIndex}].easing requires engine ${WAVE_EASING_ENGINE_VERSION} or later; engine ${engineVersion} does not support wave easing`;
      throw new RecipeError(message, [{ code: 'custom', path, message }]);
    }
  }
}

/** Reject the 2.6.0 structured-layout jitter on an older pin. */
function checkLayoutJitter(recipe: Recipe, engineVersion: string): void {
  for (const [index, layer] of recipe.layers.entries()) {
    const layouts = [layer.designs.layout, ...(layer.designs.layouts ?? [])];
    for (const layout of layouts) {
      if ('jitter' in layout && layout.jitter !== undefined) {
        const path = ['layers', index, 'designs', 'layout', 'jitter'] as const;
        const message = `layers[${index}].designs.layout.jitter requires engine 2.6.0 or later; engine ${engineVersion} does not support layout jitter`;
        throw new RecipeError(message, [{ code: 'custom', path: [...path], message } as z.core.$ZodIssue]);
      }
    }
  }
}

/** Reject tessellate `layout.angle` on a pin that predates engine 2.9.0. */
function checkTessellateAngle(recipe: Recipe, engineVersion: string): void {
  for (const [index, layer] of recipe.layers.entries()) {
    const layouts = [layer.designs.layout, ...(layer.designs.layouts ?? [])];
    for (const layout of layouts) {
      if (layout.style !== 'tessellate' || layout.angle === undefined) continue;
      const path = ['layers', index, 'designs', 'layout', 'angle'] as const;
      const message = `layers[${index}].designs.layout.angle requires engine 2.9.0 or later; engine ${engineVersion} does not support tessellate angle`;
      throw new RecipeError(message, [{ code: 'custom', path: [...path], message } as z.core.$ZodIssue]);
    }
  }
}

/** Reject stackable fills/strokes on a pin that predates engine 2.11.0. */
function checkPaintLists(recipe: Recipe, engineVersion: string): void {
  for (const [index, layer] of recipe.layers.entries()) {
    const which =
      layer.designs.fills !== undefined
        ? 'fills'
        : layer.designs.strokes !== undefined
          ? 'strokes'
          : undefined;
    if (which === undefined) continue;
    const path = ['layers', index, 'designs', which] as const;
    const message = `layers[${index}].designs.${which} requires engine 2.11.0 or later; engine ${engineVersion} does not support paint lists`;
    throw new RecipeError(message, [{ code: 'custom', path: [...path], message } as z.core.$ZodIssue]);
  }
}

/** Reject single-valued design lists on a pin that predates engine 2.12.0. */
function checkDesignLists(recipe: Recipe, engineVersion: string): void {
  for (const [index, layer] of recipe.layers.entries()) {
    const which = SINGLE_VALUED_DESIGN_LIST_KEYS.find((key) => layer.designs[key] !== undefined) as
      | SingleValuedDesignListKey
      | undefined;
    if (which === undefined) continue;
    const path = ['layers', index, 'designs', which] as const;
    const message = `layers[${index}].designs.${which} requires engine 2.12.0 or later; engine ${engineVersion} does not support design lists`;
    throw new RecipeError(message, [{ code: 'custom', path: [...path], message } as z.core.$ZodIssue]);
  }
}

/** Reject `{ color, weight }` palette entries on a pin that predates engine 2.13.0. */
function checkWeightedPalette(recipe: Recipe, engineVersion: string): void {
  for (const [layerIndex, layer] of recipe.layers.entries()) {
    const lists: Array<{ colors: readonly string[]; path: readonly (string | number)[] }> = [
      {
        colors: layer.designs.palette,
        path: ['layers', layerIndex, 'designs', 'palette']
      },
      ...(layer.designs.palettes ?? []).map((entry, paletteIndex) => ({
        colors: entry.colors,
        path: ['layers', layerIndex, 'designs', 'palettes', paletteIndex, 'colors'] as const
      }))
    ];
    for (const { colors, path } of lists) {
      for (const [entryIndex, entry] of asPaletteEntries(colors).entries()) {
        if (typeof entry === 'string') continue;
        const entryPath = [...path, entryIndex] as const;
        const message = `layers[${layerIndex}] weighted palette entry requires engine 2.13.0 or later; engine ${engineVersion} does not support weighted palette entries`;
        throw new RecipeError(message, [
          { code: 'custom', path: [...entryPath], message } as z.core.$ZodIssue
        ]);
      }
    }
  }
}

/** Reject `layers[].transform.rotate` on a pin that predates engine 2.10.0. */
function checkLayerTransformRotate(recipe: Recipe, engineVersion: string): void {
  for (const [index, layer] of recipe.layers.entries()) {
    if (layer.transform?.rotate === undefined) continue;
    const path = ['layers', index, 'transform', 'rotate'] as const;
    const message = `layers[${index}].transform.rotate requires engine 2.10.0 or later; engine ${engineVersion} does not support layer transform rotate`;
    throw new RecipeError(message, [{ code: 'custom', path: [...path], message } as z.core.$ZodIssue]);
  }
}

/**
 * One pin-policy row: feature id → minimum SemVer → whether the check runs → checker.
 * Add a future capability as a new row; do not teach frozen engines about later features.
 */
export interface EngineFeatureGate {
  /** Stable id for docs and debugging. */
  id: string;
  /** First pin that understands or enforces this feature. */
  minimum: string;
  /** True when {@link check} should run for this pin. */
  applies: (engineVersion: string) => boolean;
  check: (recipe: Recipe, engineVersion: string) => void;
}

/**
 * Shared engine feature gates for generate, store save/upgrade, and any other pin boundary.
 * Order matches the historical assert*ForEngine call order (budget → PNG → fields → layout).
 */
export const ENGINE_FEATURE_GATES: readonly EngineFeatureGate[] = [
  {
    id: 'surface',
    minimum: '2.22.0',
    applies: (version) => !engineVersionAtLeast(version, '2.22.0'),
    check(recipe, version) {
      if (recipe.surface || recipe.base?.scene.surface)
        throw new RecipeError(`Engine ${version} does not support surface. Use engine 2.22.0 or later.`);
    }
  },
  {
    id: 'parametric-shapes',
    minimum: '2.21.0',
    applies: (version) => !engineVersionAtLeast(version, '2.21.0'),
    check(recipe, version) {
      if (
        recipe.layers.some(({ designs }) => designs.template.shape !== 'triangle') ||
        recipe.base?.scene.items.some((item) => item.shape !== 'triangle')
      )
        throw new RecipeError(
          `Engine ${version} does not support parametric shapes. Use engine 2.21.0 or later.`
        );
    }
  },
  {
    id: 'flow',
    minimum: '2.20.0',
    applies: (version) => !engineVersionAtLeast(version, '2.20.0'),
    check(recipe, version) {
      if (
        recipe.layers.some(({ designs }) =>
          [designs.layout, ...(designs.layouts ?? [])].some((layout) => layout.style === 'flow')
        )
      )
        throw new RecipeError(`Engine ${version} does not support flow. Use engine 2.20.0 or later.`);
    }
  },
  {
    id: 'shared-designs',
    minimum: '2.19.0',
    applies: (version) => !engineVersionAtLeast(version, '2.19.0'),
    check(recipe, version) {
      if (hasSharedDesigns(recipe))
        throw new RecipeError(
          `Engine ${version} does not support shared designs. Use engine 2.19.0 or later.`
        );
    }
  },
  {
    id: 'item-budget',
    minimum: '1.2.0',
    applies: engineAppliesItemBudget,
    check: checkItemBudget
  },
  {
    id: 'png-legacy-base64',
    minimum: PNG_DECODED_LIMIT_ENGINE,
    applies: (engineVersion) => !engineUsesDecodedPngLimit(engineVersion),
    check: checkPngLegacyLimits
  },
  {
    id: 'fields',
    minimum: FIELDS_ENGINE_VERSION,
    applies: (engineVersion) => !engineSupportsFields(engineVersion),
    check: checkFields
  },
  {
    id: 'layout-jitter',
    minimum: STRUCTURED_LAYOUT_ENGINE_VERSION,
    applies: (engineVersion) => !engineSupportsStructuredLayouts(engineVersion),
    check: checkLayoutJitter
  },
  {
    id: 'tessellate-angle',
    minimum: TESSELLATE_ANGLE_ENGINE_VERSION,
    applies: (engineVersion) => !engineSupportsTessellateAngle(engineVersion),
    check: checkTessellateAngle
  },
  {
    id: 'layer-transform-rotate',
    minimum: LAYER_TRANSFORM_ROTATE_ENGINE_VERSION,
    applies: (engineVersion) => !engineSupportsLayerTransformRotate(engineVersion),
    check: checkLayerTransformRotate
  },
  {
    id: 'paint-lists',
    minimum: PAINT_LIST_ENGINE_VERSION,
    applies: (engineVersion) => !engineSupportsPaintLists(engineVersion),
    check: checkPaintLists
  },
  {
    id: 'design-lists',
    minimum: DESIGN_LIST_ENGINE_VERSION,
    applies: (engineVersion) => !engineSupportsDesignLists(engineVersion),
    check: checkDesignLists
  },
  {
    id: 'weighted-palette',
    minimum: WEIGHTED_PALETTE_ENGINE_VERSION,
    applies: (engineVersion) => !engineSupportsWeightedPalettes(engineVersion),
    check: checkWeightedPalette
  },
  {
    id: 'wave-easing',
    minimum: WAVE_EASING_ENGINE_VERSION,
    applies: (engineVersion) => !engineVersionAtLeast(engineVersion, WAVE_EASING_ENGINE_VERSION),
    check: checkWaveEasing
  },
  {
    id: 'palette-skip',
    minimum: '2.18.0',
    applies: (version) => !engineVersionAtLeast(version, '2.18.0'),
    check(recipe, version) {
      for (const [i, { designs }] of recipe.layers.entries()) {
        for (const key of ['fill', 'stroke', 'fills', 'strokes'] as const) {
          const value = designs[key];
          const paints = Array.isArray(value) ? value : [value];
          for (const [j, paint] of paints.entries()) {
            if (!paint) continue;
            const field =
              'skipWeight' in paint ? 'skipWeight' : 'skip' in paint && paint.skip ? 'skip' : undefined;
            if (!field) continue;
            const message = `Engine ${version} does not support palette skips. Use engine 2.18.0 or later.`;
            const path = ['layers', i, 'designs', key, ...(Array.isArray(value) ? [j] : []), field];
            throw new RecipeError(message, [{ code: 'custom', path, message }]);
          }
        }
      }
    }
  },
  {
    id: 'layer-region',
    minimum: '2.17.0',
    applies: (version) => !engineVersionAtLeast(version, '2.17.0'),
    check(recipe, version) {
      for (const [i, layer] of recipe.layers.entries()) {
        if (layer.region === undefined) continue;
        const message = `Engine ${version} does not support layer regions. Use engine 2.17.0 or later.`;
        throw new RecipeError(message, [{ code: 'custom', path: ['layers', i, 'region'], message }]);
      }
    }
  },
  {
    id: 'cell-skip',
    minimum: '2.16.0',
    applies: (version) => !engineVersionAtLeast(version, '2.16.0'),
    check(recipe, version) {
      for (const [i, { designs }] of recipe.layers.entries()) {
        for (const [j, layout] of [designs.layout, ...(designs.layouts ?? [])].entries()) {
          if (layout.style === 'random' || layout.style === 'flow') continue;
          for (const key of ['skipRatio', 'skipSeed'] as const) {
            if (layout[key] === undefined) continue;
            const path = ['layers', i, 'designs', ...(j === 0 ? ['layout'] : ['layouts', j - 1]), key];
            const message = `Engine ${version} does not support ${key}. Use engine 2.16.0 or later.`;
            throw new RecipeError(message, [{ code: 'custom', path, message }]);
          }
        }
      }
    }
  }
];

function runFeatureGate(id: string, recipe: Recipe, engineVersion: string): void {
  const gate = ENGINE_FEATURE_GATES.find((entry) => entry.id === id);
  if (gate === undefined) throw new Error(`unknown engine feature gate "${id}"`);
  if (!gate.applies(engineVersion)) return;
  gate.check(recipe, engineVersion);
}

/** Run every pin gate for this recipe. Same messages and paths as the former assert*ForEngine helpers. */
export function assertEngineFeatureGates(recipe: Recipe, engineVersion: string): void {
  for (const gate of ENGINE_FEATURE_GATES) {
    if (!gate.applies(engineVersion)) continue;
    gate.check(recipe, engineVersion);
  }
}

/**
 * Reject `designs.fields` on a pin that predates engine 2.5.0. Thin wrapper over the
 * feature-gate table so existing callers and tests keep the same export.
 */
export function assertFieldsForEngine(recipe: Recipe, engineVersion: string): void {
  runFeatureGate('fields', recipe, engineVersion);
}

/**
 * Reject the 2.6.0 structured-layout jitter on an older pin. Thin wrapper over the
 * feature-gate table so existing callers and tests keep the same export.
 */
export function assertLayoutForEngine(recipe: Recipe, engineVersion: string): void {
  runFeatureGate('layout-jitter', recipe, engineVersion);
}

/**
 * When a revision is pinned below {@link PNG_DECODED_LIMIT_ENGINE}, reject PNGs that
 * exceed the frozen base64-character cap with an upgrade hint. Never silently re-pins.
 */
export function assertPngLimitsForEngine(recipe: Recipe, engineVersion: string): void {
  runFeatureGate('png-legacy-base64', recipe, engineVersion);
}

/** Migrations from version n to n + 1, applied in order before validating against the current schema. */
const migrations: Record<number, (recipe: Record<string, unknown>) => Record<string, unknown>> = {};

function readSchemaVersion(input: unknown): number {
  if (typeof input !== 'object' || input === null || !('schemaVersion' in input)) {
    throw new RecipeError('recipe is missing "schemaVersion"');
  }
  const version = (input as { schemaVersion: unknown }).schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new RecipeError(`"schemaVersion" must be a positive integer, got ${JSON.stringify(version)}`);
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    throw new RecipeError(
      `recipe uses schemaVersion ${version}, but this engine supports up to ${CURRENT_SCHEMA_VERSION}; upgrade the engine`
    );
  }
  return version;
}

/** Boundary parser: accepts a recipe at any supported schemaVersion and returns the current shape with defaults applied. */
export function parseRecipe(input: unknown): Recipe {
  let version = readSchemaVersion(input);
  let current = input as Record<string, unknown>;

  while (version < CURRENT_SCHEMA_VERSION) {
    const migrate = migrations[version];
    if (!migrate) throw new RecipeError(`no migration from schemaVersion ${version}`);
    current = migrate(current);
    version += 1;
  }

  let expanded;
  try {
    expanded = expandDesigns(current);
  } catch (error) {
    if (error instanceof z.ZodError) throw new RecipeError(z.prettifyError(error), error.issues);
    throw error;
  }
  const result = recipeV1.safeParse(expanded);
  const decoded = new Set<string>();
  if (!result.success) {
    throw new RecipeError(z.prettifyError(result.error), result.error.issues);
  }

  for (const [index, layer] of result.data.layers.entries()) {
    const resolved = resolveStackedDesigns(layer.designs);
    if (resolved.layout.style === 'tessellate') {
      const count = layerItemCount(result.data.canvas, layer);
      const polygons = count * layerPaintPolygonsPerItem(layer);
      if (polygons > ITEM_BUDGET) {
        const paints = layerPaintPolygonsPerItem(layer);
        const message =
          paints === 1
            ? `tessellate item count (columns + 1) × rows = ${count} exceeds ${ITEM_BUDGET}; use fewer columns or a wider, shorter frame`
            : `tessellate paint count ${polygons} (${count} triangles × ${paints} visible paints) exceeds ${ITEM_BUDGET}; use fewer columns or fewer paints`;
        throw new RecipeError(message, [
          {
            code: 'custom',
            path: ['layers', index, 'designs', 'layout', 'columns'],
            message
          } as z.core.$ZodIssue
        ]);
      }
      continue;
    }
    if (resolved.layout.style !== 'sierpinski') continue;
    const count = layerItemCount(result.data.canvas, layer);
    const polygons = count * layerPaintPolygonsPerItem(layer);
    if (polygons > ITEM_BUDGET) {
      const paints = layerPaintPolygonsPerItem(layer);
      const depth = resolved.layout.depth;
      const message =
        paints === 1
          ? `sierpinski item count 3^depth = ${count} exceeds ${ITEM_BUDGET}; use depth 11 or less (got depth ${depth})`
          : `sierpinski paint count ${polygons} (3^${depth} = ${count} triangles × ${paints} visible paints) exceeds ${ITEM_BUDGET}; use a smaller depth or fewer paints`;
      throw new RecipeError(message, [
        {
          code: 'custom',
          path: ['layers', index, 'designs', 'layout', 'depth'],
          message
        } as z.core.$ZodIssue
      ]);
    }
  }

  for (const [index, layer] of result.data.layers.entries()) {
    const uris: Array<{ uri: string; path: readonly (string | number)[] }> = [];
    if (layer.designs.image?.source.uri !== undefined) {
      uris.push({
        uri: layer.designs.image.source.uri,
        path: ['layers', index, 'designs', 'image', 'source', 'uri']
      });
    }
    for (const [imageIndex, entry] of (layer.designs.images ?? []).entries()) {
      uris.push({
        uri: entry.source.uri,
        path: ['layers', index, 'designs', 'images', imageIndex, 'source', 'uri']
      });
    }
    for (const { uri, path } of uris) {
      if (decoded.has(uri)) continue;
      decoded.add(uri);
      try {
        decodePngDataUri(uri);
      } catch (error) {
        const message = (error as Error).message;
        throw new RecipeError(message, [
          {
            code: 'custom',
            path: [...path],
            message
          } as z.core.$ZodIssue
        ]);
      }
    }
  }

  // Keep the default accessible but omit it from serialized aligned recipes.
  // Re-parsing a saved revision must distinguish omission from explicit zero.
  for (const [i, { designs }] of result.data.layers.entries()) {
    if (
      [designs.layout, ...(designs.layouts ?? [])].some(
        (layout) => layout.style === 'flow' && layout.alignToTangent
      ) &&
      !Object.prototype.propertyIsEnumerable.call((expanded.layers as Recipe['layers'])[i]!.designs, 'rotate')
    ) {
      Object.defineProperty(designs, 'rotate', { enumerable: false });
    }
  }
  if (expanded !== current) preserveSource(result.data, current);
  return result.data;
}
