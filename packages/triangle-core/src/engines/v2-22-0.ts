import { decodePngDataUri, type RgbaBuffer } from '../image/png-data-uri.js';
import {
  type ColorDesign,
  type FillDesign,
  type Recipe,
  type RecipeDesigns,
  RecipeError,
  type RecipeLayer
} from '../recipe/parse-recipe.js';
import type { FieldDesign } from '../recipe/schema-v1.js';
import {
  type LockTrait,
  parseSceneItemId,
  type Scene,
  type SceneItem,
  type SceneLayer,
  type ScenePaint,
  sceneItemId,
  sceneItemSlotKey
} from '../scene.js';
import { applyToneHex, interpolateRangeHex } from './color-v2-4-0.js';
import { evaluateFieldV2_22_0 } from './field-v2-22-0.js';
import { type ImageFit, samplePixelColor } from './image-v1-4-0.js';
import { type RgbaPixel, samplePixelRgba } from './image-v2-4-0.js';
import { pixelConditionMatches, srgb8ToOklab } from './pixel-condition-v2-4-0.js';
import { createStream, type RandomStream } from './rng-v2-22-0.js';

/**
 * Frozen engine 2.22.0 (PAT-226). Flow particles use an independent stream. Shared designs resolve before generation. Retains 2.18.0 palette skips. Includes layout style `sierpinski`:
 * a classic gasket (connect midpoints, drop the middle, recurse on the three
 * corners) rooted on one equilateral triangle fitted to the layer frame and
 * centered. Depth 0 is the root alone; item count is `3^depth`. Cells are
 * numbered depth-first as top, bottom-left, bottom-right so triangle N stays
 * stable. The gasket makes no RNG draws. Size is ignored and rotate must stay
 * defined 0 (or compass N). Recipes that omit sierpinski stay byte-identical to
 * 2.14.0 (aside from the engine stamp). Older pins reject the style.
 *
 * Optional `layers[].transform.rotate` still rotates any layout about the frame
 * centre. Layouts that fill the frame generate over the AABB of the rotated
 * frame, then the frame `clipPath` culls overhang. Composition: layer rotate
 * **adds** to tessellate `layout.angle`; per-item `designs.rotate` (or a rotation
 * field) is the local angle in the rotated frame.
 *
 * Structured-layout stability from 2.6.0 (PAT-194) is unchanged: `grid` keeps
 * its rows × columns cell index, the `tessellate` mesh keeps its row-major cell
 * index, and `sierpinski` keeps its depth-first cell index.
 *
 * Fields are frozen in `field-v2-22-0.ts`. Wave easing is opt-in as of 2.14.0.
 * Weighted palette entries landed in 2.13.0. Paint lists (2.11.0) and design
 * lists (2.12.0) behave as in 2.14.0.
 */
export const ENGINE_V2_22_0 = '2.22.0';

/**
 * Same-colour stroke width (canvas px) applied to stroke-less tessellate tiles so
 * neighbouring fills cover the shared anti-aliased edge. Not run through stroke-fit.
 */
export const TESSELLATE_SEAM_HAIRLINE_PX = 0.5;
const SCENE_V2_22_0 = 1;

type PlacementSample = 'centroid' | 'vertices' | 'all';

type Canvas = Recipe['canvas'];
type Rotation = number | 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

/** Rectangle in canvas pixels that one layer's layout fills. */
interface LayoutFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface BaseLockContext {
  bySlot: Map<string, SceneItem>;
  lock: ReadonlySet<LockTrait>;
  ids: ReadonlySet<string> | undefined;
}

const compassDegrees: Record<Exclude<Rotation, number>, number> = {
  N: 0,
  NE: 45,
  E: 90,
  SE: 135,
  S: 180,
  SW: 225,
  W: 270,
  NW: 315
};

/** How far a miter corner of an equilateral triangle sticks out past the path, per unit of line width. */
const miterOverhangPerLineWidth = 0.5 / Math.cos(Math.PI / 6);

/**
 * Placement sample points for an equilateral triangle (same geometry as the SVG renderer:
 * circumradius = size/√3, vertex 0 at rotation). `centroid` is the centre only;
 * `vertices` the three corners; `all` centre plus corners.
 */
function placementSamplePoints(
  x: number,
  y: number,
  size: number,
  rotation: number,
  mode: PlacementSample
): Array<{ x: number; y: number }> {
  if (mode === 'centroid') return [{ x, y }];
  const radius = size / Math.sqrt(3);
  const vertices: Array<{ x: number; y: number }> = [];
  for (let vertex = 0; vertex < 3; vertex += 1) {
    const angle = ((rotation + vertex * 120) * Math.PI) / 180;
    vertices.push({
      x: x + radius * Math.sin(angle),
      y: y - radius * Math.cos(angle)
    });
  }
  if (mode === 'vertices') return vertices;
  return [{ x, y }, ...vertices];
}

/** True when any sample point matches `when` (pixels to avoid). */
function placementConditionMatches(
  sampleRgba: (x: number, y: number) => RgbaPixel | null,
  when: NonNullable<RecipeDesigns['placement']>['when'],
  points: Array<{ x: number; y: number }>
): boolean {
  return points.some((point) => pixelConditionMatches(sampleRgba(point.x, point.y), when));
}

function layerOpacity(layer: RecipeLayer): number {
  return layer.opacity ?? 1;
}

function layerBlend(layer: RecipeLayer): SceneLayer['blend'] {
  return layer.blend ?? 'normal';
}

function isDefaultStyle(layer: RecipeLayer): boolean {
  return layerOpacity(layer) === 1 && layerBlend(layer) === 'normal';
}

function normalizeDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/** Non-zero layer transform.rotate (0 / N / omitted → no clip from this path). */
function layerTransformRotateDeg(layer: RecipeLayer): number {
  const rotate = layer.transform?.rotate;
  if (rotate === undefined) return 0;
  return normalizeDegrees(toDegrees(rotate));
}

/**
 * Framed tessellate (PAT-122) and an explicit frame with a non-zero layer
 * transform.rotate (PAT-251) need a scene layer so SVG can attach a clipPath.
 * Unframed layouts stay canvas-only, matching unframed tessellate `layout.angle`.
 */
function layerFrameClip(canvas: Canvas, layer: RecipeLayer): SceneLayer['clip'] | undefined {
  const framedTessellate = layer.designs.layout.style === 'tessellate' && layer.frame !== undefined;
  const framedLayerRotate = layer.frame !== undefined && layerTransformRotateDeg(layer) !== 0;
  if (!framedTessellate && !framedLayerRotate) return undefined;
  return resolveLayerLayoutFrame(canvas, layer);
}

function sceneLayers(recipe: Recipe): SceneLayer[] | undefined {
  const clips = recipe.layers.map((layer) => layerFrameClip(recipe.canvas, layer));
  const anyClip = clips.some((clip) => clip !== undefined);
  if (
    recipe.layers.length === 1 &&
    recipe.layers.every((layer) => isDefaultStyle(layer) && !layer.region) &&
    !anyClip
  ) {
    return undefined;
  }
  return recipe.layers.map((layer, index) => ({
    index,
    ...(layer.name === undefined ? {} : { name: layer.name }),
    ...(layer.region && { region: layer.region }),
    opacity: layerOpacity(layer),
    blend: layerBlend(layer),
    ...(clips[index] === undefined ? {} : { clip: clips[index] })
  }));
}

/** Axis-aligned coverage rect for a frame rotated about its centre (2.9.0 math). */
function rotatedCoverageFrame(frame: LayoutFrame, angleDegrees: number): LayoutFrame {
  const angle = normalizeDegrees(angleDegrees);
  if (angle === 0) return frame;
  const rad = (angle * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const width = frame.width * cos + frame.height * sin;
  const height = frame.width * sin + frame.height * cos;
  const cx = frame.x + frame.width / 2;
  const cy = frame.y + frame.height / 2;
  return { x: cx - width / 2, y: cy - height / 2, width, height };
}

/** Screen-space clockwise-from-up rotation of a point about (cx, cy). */
function rotatePointAbout(
  x: number,
  y: number,
  cx: number,
  cy: number,
  angleDegrees: number
): { x: number; y: number } {
  const rad = (angleDegrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = x - cx;
  const dy = y - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

function buildBaseLock(base: Recipe['base']): BaseLockContext | undefined {
  if (base === undefined) return undefined;
  const bySlot = new Map<string, SceneItem>();
  for (const item of base.scene.items) {
    const parsed = parseSceneItemId(item.id);
    const slot = parsed?.slotKey ?? sceneItemSlotKey(item.layer, bySlot.size);
    bySlot.set(slot, item);
  }
  return {
    bySlot,
    lock: new Set(base.lock),
    ids: base.ids === undefined ? undefined : new Set(base.ids)
  };
}

function resolveBaseItem(
  base: BaseLockContext | undefined,
  layerIndex: number,
  index: number
): { item: SceneItem; traits: ReadonlySet<LockTrait> } | undefined {
  if (base === undefined) return undefined;
  const item = base.bySlot.get(sceneItemSlotKey(layerIndex, index));
  if (item === undefined) return undefined;
  if (base.ids !== undefined && !base.ids.has(item.id ?? '')) return undefined;
  return { item, traits: base.lock };
}

export function generateV2_22_0(recipe: Recipe, seed: string): Scene {
  const layers = sceneLayers(recipe);
  const base = buildBaseLock(recipe.base);
  return {
    sceneVersion: SCENE_V2_22_0,
    engineVersion: ENGINE_V2_22_0,
    schemaVersion: recipe.schemaVersion,
    seed,
    canvas: { ...recipe.canvas },
    ...(recipe.surface && { surface: recipe.surface }),
    ...(recipe.surface?.some((pass) => pass.type === 'dither') && {
      surfacePalette: [
        ...new Set(
          recipe.layers.flatMap(({ designs }) =>
            paletteEntryColors(asPaletteEntries(resolveStackedDesigns(designs).palette))
          )
        )
      ]
    }),
    ...(layers === undefined ? {} : { layers }),
    items: recipe.layers.flatMap((layer, layerIndex) =>
      generateLayer(recipe.canvas, layer, layerIndex, seed, base)
    )
  };
}

/**
 * Maps a layer onto the canvas. An omitted `frame` fills the canvas at (0, 0),
 * the same path as engine 1.3.0. Image fit still maps over the full canvas, not
 * the layout frame.
 */
function resolveLayerLayoutFrame(canvas: Canvas, layer: RecipeLayer): LayoutFrame {
  const frame = layer.frame;
  if (frame === undefined) {
    return { x: 0, y: 0, width: canvas.width, height: canvas.height };
  }
  if (frame.format === 'pixel') {
    return { x: frame.x, y: frame.y, width: frame.width, height: frame.height };
  }
  return {
    x: (frame.x / 100) * canvas.width,
    y: (frame.y / 100) * canvas.height,
    width: (frame.width / 100) * canvas.width,
    height: (frame.height / 100) * canvas.height
  };
}

function needsPixel(designs: RecipeDesigns): boolean {
  if (designs.fills?.some((paint) => paint.basis === 'pixel')) return true;
  if (designs.strokes?.some((paint) => paint.basis === 'pixel')) return true;
  return designs.fill.basis === 'pixel' || designs.stroke.basis === 'pixel';
}

function needsImage(designs: RecipeDesigns): boolean {
  return needsPixel(designs) || designs.placement !== undefined || designs.tone !== undefined;
}

type DesignListMeta = { id?: string; label?: string; hidden?: boolean };

/** Last visible entry wins; index 0 is the bottom of the stack (same as paints). */
function topmostVisibleEntry<T extends DesignListMeta>(list: readonly T[] | undefined): T | undefined {
  if (list === undefined) return undefined;
  for (let index = list.length - 1; index >= 0; index -= 1) {
    const entry = list[index];
    if (entry !== undefined && entry.hidden !== true) return entry;
  }
  return undefined;
}

function stripDesignListMeta<T extends DesignListMeta>(entry: T): Omit<T, 'id' | 'label' | 'hidden'> {
  const { id: _id, label: _label, hidden: _hidden, ...rest } = entry;
  return rest;
}

/**
 * Collapse single-valued design lists onto singular fields for generation.
 * Paint lists stay intact for the stack path. Frozen copy of the live helper —
 * do not import live `resolveStackedDesigns` into this engine.
 */
function resolveStackedDesigns(designs: RecipeDesigns): RecipeDesigns {
  // An omitted rotate on aligned flow is non-enumerable. Only an authored
  // rotation or a visible rotation stack entry overrides the tangent.
  const next: RecipeDesigns = { ...designs };

  const layoutEntry = topmostVisibleEntry(designs.layouts);
  if (layoutEntry !== undefined) {
    next.layout = stripDesignListMeta(layoutEntry) as RecipeDesigns['layout'];
  }
  delete next.layouts;

  const sizeEntry = topmostVisibleEntry(designs.sizes);
  if (sizeEntry !== undefined) {
    next.size = stripDesignListMeta(sizeEntry) as RecipeDesigns['size'];
  }
  delete next.sizes;

  const paletteEntry = topmostVisibleEntry(designs.palettes);
  if (paletteEntry !== undefined) {
    next.palette = paletteEntry.colors;
  }
  delete next.palettes;

  const rotateEntry = topmostVisibleEntry(designs.rotates);
  if (rotateEntry !== undefined) {
    next.rotate = stripDesignListMeta(rotateEntry) as RecipeDesigns['rotate'];
  }
  delete next.rotates;

  const lineEntry = topmostVisibleEntry(designs.lines);
  if (lineEntry !== undefined) {
    next.line = stripDesignListMeta(lineEntry) as RecipeDesigns['line'];
  }
  delete next.lines;

  const toneEntry = topmostVisibleEntry(designs.tones);
  if (toneEntry !== undefined) {
    next.tone = stripDesignListMeta(toneEntry) as RecipeDesigns['tone'];
  }
  delete next.tones;

  const placementEntry = topmostVisibleEntry(designs.placements);
  if (placementEntry !== undefined) {
    next.placement = stripDesignListMeta(placementEntry) as RecipeDesigns['placement'];
  }
  delete next.placements;

  const imageEntry = topmostVisibleEntry(designs.images);
  if (imageEntry !== undefined) {
    next.image = stripDesignListMeta(imageEntry) as RecipeDesigns['image'];
  }
  delete next.images;

  return next;
}

/**
 * One evaluator seed per field, drawn from `seed:layerN:field` at layer start.
 * Only noise reads it; geometric fields ignore the seed but still take part so
 * every field has an independent lattice if it becomes noise. Returns undefined
 * when the layer has no fields, so no field stream is ever created without them.
 * The same stream then supplies one density draw per slot (only when a density
 * field exists); other transforms never advance it further.
 */
interface FieldContext {
  seeds: string[];
  random: RandomStream;
}

function resolveFieldSeeds(
  designs: RecipeDesigns,
  layerIndex: number,
  seed: string
): FieldContext | undefined {
  if (designs.fields === undefined) return undefined;
  const random = createStream(seed, layerIndex, 'field');
  return {
    seeds: designs.fields.map((_field, index) => `${seed}:${index}:${random.float()}`),
    random
  };
}

/** The single field for one target and its evaluator seed, if the layer has one. */
function targetField(
  designs: RecipeDesigns,
  fieldContext: FieldContext | undefined,
  target: FieldDesign['target']
): { field: FieldDesign; seed: string } | undefined {
  const fields = designs.fields;
  if (fields === undefined || fieldContext === undefined) return undefined;
  const index = fields.findIndex((field) => field.target === target);
  if (index < 0) return undefined;
  const field = fields[index];
  const seed = fieldContext.seeds[index];
  return field === undefined || seed === undefined ? undefined : { field, seed };
}

/** Recipe size units (percent or pixels) → canvas pixels, exactly as `resolveSize` does. */
function sizeToCanvasPixels(value: number, size: RecipeDesigns['size'], canvas: Canvas): number {
  if (size.format === 'pixel') return value;
  return (value / 100) * (size.basis === 'canvas-width' ? canvas.width : canvas.height);
}

/**
 * A size field's output is already in `designs.size` units. Clamp it to the
 * existing min/max so a field can never draw outside the declared size range,
 * then use the shared format/basis conversion. No size-stream draw is made.
 */
function resolveFieldSize(
  field: FieldDesign,
  seed: string,
  size: RecipeDesigns['size'],
  canvas: Canvas,
  x: number,
  y: number
): number {
  const sampled = evaluateFieldV2_22_0(field, x / canvas.width, y / canvas.height, seed);
  const clamped = Math.min(size.max, Math.max(size.min, sampled));
  return sizeToCanvasPixels(clamped, size, canvas);
}

/**
 * A rotation field's output is already degrees clockwise from up, the same units
 * as `designs.rotate`, so it sets the angle absolutely. It replaces the rotate
 * draw (no draw from `seed:layerN:rotate`); the field output is used as-is, so a
 * range like -180..180 points as written. A locked rotation wins.
 */
function resolveFieldRotation(
  field: FieldDesign,
  seed: string,
  canvas: Canvas,
  x: number,
  y: number
): number {
  return evaluateFieldV2_22_0(field, x / canvas.width, y / canvas.height, seed);
}

/**
 * A colour field's output is an OKLCH lightness offset in the same units as
 * `designs.tone.amount`: the sampled value is added to L by tone's `shift`
 * mapping and clamped to [0, 1], keeping C and h. Range is used as written, so
 * `{ min: -0.3, max: 0.3 }` is a ±0.3 L ramp. Hue is untouched because tone's
 * mapping is lightness-only; colour fields reuse it rather than adding a second
 * colour path. It applies to the fill, tone's default target.
 */
function resolveFieldColour(field: FieldDesign, seed: string, canvas: Canvas, x: number, y: number): number {
  return evaluateFieldV2_22_0(field, x / canvas.width, y / canvas.height, seed);
}

/** Null colours stay null, exactly as tone does. */
function applyFieldColour(fill: string | null, lightnessOffset: number): string | null {
  return fill === null ? null : applyToneHex(fill, 'shift', lightnessOffset, 0);
}

/**
 * A density field's output is a keep probability, clamped to [0, 1]: values at or
 * below 0 keep nothing and values at or above 1 keep everything. Each slot has
 * one uniform draw from `seed:layerN:field`; it is culled when the draw is below
 * `1 - keep`. This runs after placement resolves, so culling never moves a
 * surviving triangle and never changes placement retry accounting.
 */
function densitySkips(
  field: FieldDesign,
  seed: string,
  canvas: Canvas,
  x: number,
  y: number,
  draw: number
): boolean {
  const sampled = evaluateFieldV2_22_0(field, x / canvas.width, y / canvas.height, seed);
  const keep = Math.min(1, Math.max(0, sampled));
  return draw < 1 - keep;
}

/** True when the layer declares a field for `target`, without creating a stream. */
function hasFieldTarget(designs: RecipeDesigns, target: FieldDesign['target']): boolean {
  return designs.fields?.some((field) => field.target === target) === true;
}

type FillPaint = NonNullable<RecipeDesigns['fills']>[number];
type StrokePaint = NonNullable<RecipeDesigns['strokes']>[number];

interface StackColor {
  role: 'fill' | 'stroke';
  color: string | null;
  lineWidth: number;
  sampledLine: number;
  opacity: number;
  pixel: boolean;
}

function paintStreamCache(seed: string, layerIndex: number): (name: string) => RandomStream {
  const cache = new Map<string, RandomStream>();
  return (name) => {
    const existing = cache.get(name);
    if (existing !== undefined) return existing;
    const stream = createStream(seed, layerIndex, name);
    cache.set(name, stream);
    return stream;
  };
}

function paintKey(kind: 'fill' | 'stroke' | 'line', index: number, id: string | undefined): string {
  return `${kind}:${id ?? index}`;
}

function asColorDesign(paint: StrokePaint | FillPaint): ColorDesign {
  switch (paint.basis) {
    case 'range':
      return { basis: 'range', from: paint.from, to: paint.to };
    case 'defined':
      return { basis: 'defined', color: paint.color };
    case 'none':
      return { basis: 'none' };
    case 'random':
      return { basis: 'random' };
    case 'palette-selected':
      return { basis: 'palette-selected' };
    case 'palette-random':
    case 'palette-loop':
    case 'palette-loop-reverse':
      return paint;
    case 'pixel':
      return { basis: 'pixel' };
    case 'match-stroke':
      return { basis: 'none' };
  }
}

function asFillDesign(paint: FillPaint): FillDesign {
  if (paint.basis === 'match-stroke') return { basis: 'match-stroke', colors: paint.colors };
  return asColorDesign(paint);
}

function strokeFitSize(rawSize: number, lineWidth: number): number {
  return Math.max(0, rawSize - (lineWidth / 2 + 2 * lineWidth * miterOverhangPerLineWidth));
}

function widestStroke(strokes: readonly StackColor[]): number {
  let width = 0;
  for (const stroke of strokes) {
    if (stroke.color !== null && stroke.lineWidth > width) width = stroke.lineWidth;
  }
  return width;
}

interface PaintLocks {
  lockFill: boolean;
  lockStroke: boolean;
  lockLine: boolean;
  fill: string | null;
  stroke: string | null;
  lineWidth: number;
}

/** Resolve one triangle's paint stack. Each paint draws from its own stream, once. */
function resolvePaintStack(
  designs: RecipeDesigns,
  itemIndex: number,
  rawSize: number,
  canvas: Canvas,
  sampled: string | null,
  streamFor: (name: string) => RandomStream,
  singular: { fill: RandomStream; stroke: RandomStream; line: RandomStream },
  locks: PaintLocks | undefined
): { fills: StackColor[]; strokes: StackColor[] } {
  const strokes: StackColor[] = [];
  let topDesign: ColorDesign = { basis: 'none' };
  let topColor: string | null = null;

  if (designs.strokes === undefined) {
    const color =
      locks?.lockStroke === true
        ? locks.stroke
        : resolveColor(designs.stroke, designs.palette, itemIndex, singular.stroke, sampled);
    const sampledLine =
      locks?.lockLine === true
        ? locks.lineWidth
        : resolveLineWidth(designs.line, rawSize, canvas, singular.line);
    topDesign = designs.stroke;
    topColor = color;
    if (color !== null || designs.stroke.basis === 'pixel') {
      strokes.push({
        role: 'stroke',
        color,
        sampledLine,
        lineWidth: color === null ? 0 : sampledLine,
        opacity: 1,
        pixel: designs.stroke.basis === 'pixel'
      });
    }
  } else {
    for (const [index, paint] of designs.strokes.entries()) {
      if (paint.hidden === true || paint.basis === 'none') continue;
      const color = resolveColor(
        asColorDesign(paint),
        designs.palette,
        itemIndex,
        streamFor(paintKey('stroke', index, paint.id)),
        sampled
      );
      const sampledLine = resolveLineWidth(
        paint.line ?? designs.line,
        rawSize,
        canvas,
        streamFor(paintKey('line', index, paint.id))
      );
      topDesign = asColorDesign(paint);
      topColor = color;
      if (color === null && paint.basis !== 'pixel') continue;
      strokes.push({
        role: 'stroke',
        color,
        sampledLine,
        lineWidth: color === null ? 0 : sampledLine,
        opacity: paint.opacity ?? 1,
        pixel: paint.basis === 'pixel'
      });
    }
  }

  const fills: StackColor[] = [];
  if (designs.fills === undefined) {
    const color =
      locks?.lockFill === true
        ? locks.fill
        : resolveFill(designs.fill, designs.palette, itemIndex, singular.fill, topDesign, topColor, sampled);
    if (color !== null || designs.fill.basis === 'pixel') {
      fills.push({
        role: 'fill',
        color,
        sampledLine: 0,
        lineWidth: 0,
        opacity: 1,
        pixel: designs.fill.basis === 'pixel'
      });
    }
  } else {
    for (const [index, paint] of designs.fills.entries()) {
      if (paint.hidden === true || paint.basis === 'none') continue;
      const color = resolveFill(
        asFillDesign(paint),
        designs.palette,
        itemIndex,
        streamFor(paintKey('fill', index, paint.id)),
        topDesign,
        topColor,
        sampled
      );
      if (color === null && paint.basis !== 'pixel') continue;
      fills.push({
        role: 'fill',
        color,
        sampledLine: 0,
        lineWidth: 0,
        opacity: paint.opacity ?? 1,
        pixel: paint.basis === 'pixel'
      });
    }
  }

  return { fills, strokes };
}

function resamplePixelPaints(entries: StackColor[], sampled: string | null): void {
  for (const entry of entries) {
    if (!entry.pixel) continue;
    entry.color = sampled;
    if (entry.role === 'stroke') entry.lineWidth = sampled === null ? 0 : entry.sampledLine;
  }
}

function applyFieldToFills(fills: StackColor[], lightnessOffset: number | undefined): void {
  if (lightnessOffset === undefined) return;
  for (const fill of fills) fill.color = applyFieldColour(fill.color, lightnessOffset);
}

function applyToneToStack(
  designs: RecipeDesigns,
  fills: StackColor[],
  strokes: StackColor[],
  pixel: RgbaPixel | null
): void {
  const tone = designs.tone;
  if (tone === undefined || !pixelConditionMatches(pixel, tone.when) || pixel === null) return;
  const pixelL = srgb8ToOklab(pixel).l;
  for (const target of tone.targets) {
    const group = target === 'fill' ? fills : strokes;
    for (const entry of group) {
      if (entry.color !== null) entry.color = applyToneHex(entry.color, tone.mode, tone.amount, pixelL);
    }
  }
}

function stackItem(
  partial: Omit<SceneItem, 'fill' | 'stroke' | 'lineWidth' | 'paints'>,
  fills: readonly StackColor[],
  strokes: readonly StackColor[],
  hairline: boolean
): SceneItem {
  const paints: ScenePaint[] = [];
  for (const fill of fills) {
    if (fill.color === null) continue;
    const paint: ScenePaint = { fill: fill.color, stroke: null, lineWidth: 0 };
    if (fill.opacity !== 1) paint.opacity = fill.opacity;
    paints.push(paint);
  }
  for (const stroke of strokes) {
    if (stroke.color === null) continue;
    const paint: ScenePaint = { fill: null, stroke: stroke.color, lineWidth: stroke.lineWidth };
    if (stroke.opacity !== 1) paint.opacity = stroke.opacity;
    paints.push(paint);
  }
  if (
    hairline &&
    paints.some((paint) => paint.fill !== null) &&
    paints.every((paint) => paint.stroke === null)
  ) {
    const topFill = [...paints].reverse().find((paint) => paint.fill !== null);
    if (topFill) {
      topFill.stroke = topFill.fill;
      topFill.lineWidth = TESSELLATE_SEAM_HAIRLINE_PX;
    }
  }
  const topFill = [...paints].reverse().find((paint) => paint.fill !== null)?.fill ?? null;
  const topStroke = [...paints].reverse().find((paint) => paint.stroke !== null);
  return {
    ...partial,
    fill: topFill,
    stroke: topStroke?.stroke ?? null,
    lineWidth: topStroke?.lineWidth ?? 0,
    paints
  };
}

/**
 * Paint-list layers (PAT-262). The singular `generateLayer` path is not used,
 * so recipes without `fills` / `strokes` stay on the 2.10.0 draw sequence.
 * Fill lock applies only when `fills` is absent; stroke and line locks apply
 * only when `strokes` is absent. Position, size, and rotation locks always apply.
 */
function generatePaintListLayer(
  canvas: Canvas,
  layer: RecipeLayer,
  layerIndex: number,
  seed: string,
  base: BaseLockContext | undefined
): SceneItem[] {
  const designs = layer.designs;
  const frame = resolveLayerLayoutFrame(canvas, layer);
  const streamFor = paintStreamCache(seed, layerIndex);
  const singular = {
    fill: createStream(seed, layerIndex, 'fill'),
    stroke: createStream(seed, layerIndex, 'stroke'),
    line: createStream(seed, layerIndex, 'line')
  };
  const position = createStream(seed, layerIndex, 'position');
  const sizeStream = createStream(seed, layerIndex, 'size');
  const rotateStream = createStream(seed, layerIndex, 'rotate');
  const placementRandom =
    designs.placement === undefined ? undefined : createStream(seed, layerIndex, 'placement');
  let image: RgbaBuffer | undefined;
  let fit: ImageFit = 'cover';
  if (needsImage(designs)) {
    if (designs.image === undefined) {
      throw new RecipeError(
        designs.placement !== undefined
          ? 'placement requires designs.image'
          : designs.tone !== undefined
            ? 'tone requires designs.image'
            : 'fill or stroke basis "pixel" requires designs.image'
      );
    }
    try {
      image = decodePngDataUri(designs.image.source.uri);
    } catch (error) {
      throw new RecipeError((error as Error).message);
    }
    fit = designs.image.fit;
  }
  const sample = (x: number, y: number) =>
    image === undefined ? null : samplePixelColor(image, canvas, fit, x, y);
  const sampleRgba = (x: number, y: number) =>
    image === undefined ? null : samplePixelRgba(image, canvas, fit, x, y);
  const layerRotateDeg = layerTransformRotateDeg(layer);
  const cx = frame.x + frame.width / 2;
  const cy = frame.y + frame.height / 2;
  const layoutFrame = layerRotateDeg === 0 ? frame : rotatedCoverageFrame(frame, layerRotateDeg);

  if (designs.layout.style === 'tessellate') {
    return tessellatePaintLayer(
      canvas,
      designs,
      designs.layout.columns,
      designs.layout.jitter ?? 0,
      designs.layout.angle,
      layerRotateDeg,
      frame,
      layerIndex,
      seed,
      base,
      streamFor,
      singular,
      position,
      sample,
      sampleRgba
    );
  }

  if (designs.layout.style === 'sierpinski') {
    return sierpinskiPaintLayer(
      canvas,
      designs,
      designs.layout.depth,
      layerRotateDeg,
      frame,
      layoutFrame,
      layerIndex,
      seed,
      base,
      streamFor,
      singular,
      sample,
      sampleRgba
    );
  }

  const particle = flowParticles(designs.layout, layoutFrame, seed, layerIndex);
  const count =
    designs.layout.style === 'grid' ? designs.layout.rows * designs.layout.columns : designs.layout.count;
  const fieldContext = resolveFieldSeeds(designs, layerIndex, seed);
  const sizeTarget = targetField(designs, fieldContext, 'size');
  const rotationTarget = targetField(designs, fieldContext, 'rotation');
  const colourTarget = targetField(designs, fieldContext, 'colour');
  const densityTarget = targetField(designs, fieldContext, 'density');
  const items: SceneItem[] = [];
  const skipCell = cellSkipper(designs.layout, seed, layerIndex);
  const placement = designs.placement;

  for (let index = 0; index < count; index += 1) {
    const skipped = skipCell();
    const densityDraw = densityTarget === undefined ? undefined : fieldContext?.random.float();
    const id = sceneItemId(seed, layerIndex, index);
    const pinned = resolveBaseItem(base, layerIndex, index);
    const traits = pinned?.traits;
    const lockPosition = traits?.has('position') === true;
    const lockSize = traits?.has('size') === true;
    const lockRotation = traits?.has('rotation') === true;
    const lockFill = traits?.has('fill') === true && designs.fills === undefined;
    const lockStroke = traits?.has('stroke') === true && designs.strokes === undefined;
    const lockLine = traits?.has('line') === true && designs.strokes === undefined;

    const advected = particle?.();
    let x: number;
    let y: number;
    if (lockPosition && pinned) {
      x = pinned.item.x;
      y = pinned.item.y;
    } else {
      const spot = advected ?? resolvePosition(designs.layout, layoutFrame, index, position);
      if (layerRotateDeg === 0) {
        x = spot.x;
        y = spot.y;
      } else {
        const rotated = rotatePointAbout(spot.x, spot.y, cx, cy, layerRotateDeg);
        x = rotated.x;
        y = rotated.y;
      }
    }

    const rawSize =
      lockSize && pinned
        ? pinned.item.size
        : sizeTarget !== undefined
          ? resolveFieldSize(sizeTarget.field, sizeTarget.seed, designs.size, canvas, x, y)
          : resolveSize(designs.size, canvas, sizeStream);

    const stack = resolvePaintStack(
      designs,
      index,
      rawSize,
      canvas,
      sample(x, y),
      streamFor,
      singular,
      pinned
        ? {
            lockFill,
            lockStroke,
            lockLine,
            fill: pinned.item.fill,
            stroke: pinned.item.stroke,
            lineWidth: pinned.item.lineWidth
          }
        : undefined
    );

    const fitWidth = widestStroke(stack.strokes);
    const size = lockSize && pinned ? pinned.item.size : strokeFitSize(rawSize, fitWidth);
    const localRotation =
      lockRotation && pinned
        ? pinned.item.rotation
        : rotationTarget !== undefined
          ? resolveFieldRotation(rotationTarget.field, rotationTarget.seed, canvas, x, y)
          : advected && designs.layout.style === 'flow' && designs.layout.alignToTangent && !designs.rotate
            ? advected.rotation
            : resolveRotation(designs.rotate ?? { basis: 'defined', value: 0 }, index, rotateStream);
    const rotation = lockRotation && pinned ? localRotation : localRotation + layerRotateDeg;
    const fieldLightness =
      colourTarget === undefined || lockFill
        ? undefined
        : resolveFieldColour(colourTarget.field, colourTarget.seed, canvas, x, y);

    if (!lockPosition && placement !== undefined && placementRandom !== undefined) {
      const sampleMode: PlacementSample = placement.sample ?? 'centroid';
      let matched = placementConditionMatches(
        sampleRgba,
        placement.when,
        placementSamplePoints(x, y, size, rotation, sampleMode)
      );
      let relocated = false;
      if (matched && placement.action === 'retry') {
        const attempts = placement.maxAttempts ?? 4;
        for (let attempt = 0; attempt < attempts; attempt += 1) {
          const nextLocalX = layoutFrame.x + placementRandom.range(0, layoutFrame.width);
          const nextLocalY = layoutFrame.y + placementRandom.range(0, layoutFrame.height);
          const next =
            layerRotateDeg === 0
              ? { x: nextLocalX, y: nextLocalY }
              : rotatePointAbout(nextLocalX, nextLocalY, cx, cy, layerRotateDeg);
          if (
            !placementConditionMatches(
              sampleRgba,
              placement.when,
              placementSamplePoints(next.x, next.y, size, rotation, sampleMode)
            )
          ) {
            x = next.x;
            y = next.y;
            matched = false;
            relocated = true;
            break;
          }
        }
      }
      if (matched) continue;
      if (relocated) {
        const resampled = sample(x, y);
        resamplePixelPaints(stack.fills, resampled);
        resamplePixelPaints(stack.strokes, resampled);
      }
    }

    if (skipped && !(lockPosition && pinned)) continue;
    if (
      densityTarget !== undefined &&
      densityDraw !== undefined &&
      !(lockPosition && pinned) &&
      densitySkips(densityTarget.field, densityTarget.seed, canvas, x, y, densityDraw)
    ) {
      continue;
    }

    applyFieldToFills(stack.fills, fieldLightness);
    applyToneToStack(designs, stack.fills, stack.strokes, sampleRgba(x, y));
    items.push(
      stackItem(
        { ...designs.template, layer: layerIndex, id, x, y, size, rotation },
        stack.fills,
        stack.strokes,
        false
      )
    );
  }

  return items;
}

function tessellatePaintLayer(
  canvas: Canvas,
  designs: RecipeDesigns,
  columns: number,
  jitter: number,
  angle: Rotation | undefined,
  layerRotateDeg: number,
  frame: LayoutFrame,
  layerIndex: number,
  seed: string,
  base: BaseLockContext | undefined,
  streamFor: (name: string) => RandomStream,
  singular: { fill: RandomStream; stroke: RandomStream; line: RandomStream },
  position: RandomStream,
  sample: (x: number, y: number) => string | null,
  sampleRgba: (x: number, y: number) => RgbaPixel | null
): SceneItem[] {
  const side = (2 * frame.width) / columns;
  const rowHeight = (side * Math.sqrt(3)) / 2;
  const angleDeg = normalizeDegrees((angle === undefined ? 0 : toDegrees(angle)) + layerRotateDeg);
  const cx = frame.x + frame.width / 2;
  const cy = frame.y + frame.height / 2;
  let originX = frame.x;
  let originY = frame.y;
  let colSteps = columns;
  let rows = Math.ceil(frame.height / rowHeight);
  if (angleDeg !== 0) {
    const coverRad = (angleDeg * Math.PI) / 180;
    const coverCos = Math.abs(Math.cos(coverRad));
    const coverSin = Math.abs(Math.sin(coverRad));
    const coverWidth = frame.width * coverCos + frame.height * coverSin;
    const coverHeight = frame.width * coverSin + frame.height * coverCos;
    originX = cx - coverWidth / 2;
    originY = cy - coverHeight / 2;
    colSteps = Math.ceil(coverWidth / (side / 2) - 1e-12);
    rows = Math.ceil(coverHeight / rowHeight - 1e-12);
  }
  const rotRad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rotRad);
  const sin = Math.sin(rotRad);
  const items: SceneItem[] = [];
  const skipCell = cellSkipper(designs.layout, seed, layerIndex);
  const fieldContext =
    hasFieldTarget(designs, 'colour') || hasFieldTarget(designs, 'density')
      ? resolveFieldSeeds(designs, layerIndex, seed)
      : undefined;
  const colourTarget = fieldContext === undefined ? undefined : targetField(designs, fieldContext, 'colour');
  const densityTarget =
    fieldContext === undefined ? undefined : targetField(designs, fieldContext, 'density');

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column <= colSteps; column += 1) {
      const skipped = skipCell();
      const densityDraw = densityTarget === undefined ? undefined : fieldContext?.random.float();
      const index = row * (colSteps + 1) + column;
      const id = sceneItemId(seed, layerIndex, index);
      const pinned = resolveBaseItem(base, layerIndex, index);
      const traits = pinned?.traits;
      const lockPosition = traits?.has('position') === true;
      const lockSize = traits?.has('size') === true;
      const lockRotation = traits?.has('rotation') === true;
      const lockFill = traits?.has('fill') === true && designs.fills === undefined;
      const lockStroke = traits?.has('stroke') === true && designs.strokes === undefined;
      const lockLine = traits?.has('line') === true && designs.strokes === undefined;
      const up = (column + row) % 2 === 0;
      const cellX = originX + (column * side) / 2;
      const cellY = originY + row * rowHeight + (up ? (2 * rowHeight) / 3 : rowHeight / 3);
      let latticeX = cellX;
      let latticeY = cellY;
      if (angleDeg !== 0) {
        const dx = cellX - cx;
        const dy = cellY - cy;
        latticeX = cx + dx * cos - dy * sin;
        latticeY = cy + dx * sin + dy * cos;
      }
      let x = latticeX;
      let y = latticeY;
      if (lockPosition && pinned) {
        x = pinned.item.x;
        y = pinned.item.y;
      } else if (jitter > 0) {
        const randomX = frame.x + position.range(0, frame.width);
        const randomY = frame.y + position.range(0, frame.height);
        if (jitter === 1) {
          x = randomX;
          y = randomY;
        } else {
          x = latticeX + jitter * (randomX - latticeX);
          y = latticeY + jitter * (randomY - latticeY);
        }
      }

      const stack = resolvePaintStack(
        designs,
        index,
        side,
        canvas,
        sample(x, y),
        streamFor,
        singular,
        pinned
          ? {
              lockFill,
              lockStroke,
              lockLine,
              fill: pinned.item.fill,
              stroke: pinned.item.stroke,
              lineWidth: pinned.item.lineWidth
            }
          : undefined
      );
      const size = lockSize && pinned ? pinned.item.size : strokeFitSize(side, widestStroke(stack.strokes));
      const rotation = lockRotation && pinned ? pinned.item.rotation : (up ? 0 : 180) + angleDeg;
      const placement = designs.placement;
      if (
        !lockPosition &&
        placement !== undefined &&
        placementConditionMatches(
          sampleRgba,
          placement.when,
          placementSamplePoints(x, y, size, rotation, placement.sample ?? 'centroid')
        )
      ) {
        continue;
      }
      if (skipped && !(lockPosition && pinned)) continue;
      if (
        densityTarget !== undefined &&
        densityDraw !== undefined &&
        !(lockPosition && pinned) &&
        densitySkips(densityTarget.field, densityTarget.seed, canvas, x, y, densityDraw)
      ) {
        continue;
      }
      if (!lockFill && colourTarget !== undefined) {
        applyFieldToFills(
          stack.fills,
          resolveFieldColour(colourTarget.field, colourTarget.seed, canvas, x, y)
        );
      }
      applyToneToStack(designs, stack.fills, stack.strokes, sampleRgba(x, y));
      items.push(
        stackItem(
          { ...designs.template, layer: layerIndex, id, x, y, size, rotation },
          stack.fills,
          stack.strokes,
          true
        )
      );
    }
  }
  return items;
}

// Consume one independent draw per cell before placement can discard it.
// Apply the result after sampling so gaps never shift other design streams.
function cellSkipper(layout: RecipeDesigns['layout'], seed: string, layerIndex: number) {
  if (layout.style === 'random' || layout.style === 'flow' || !layout.skipRatio) return () => false;
  const { skipRatio, skipSeed } = layout;
  const stream =
    skipSeed === undefined
      ? createStream(seed, layerIndex, 'cell-skip')
      : createStream(skipSeed, 0, 'shared-cell-skip');
  return () => stream.float() < skipRatio;
}

function generateLayer(
  canvas: Canvas,
  layer: RecipeLayer,
  layerIndex: number,
  seed: string,
  base: BaseLockContext | undefined
): SceneItem[] {
  const resolvedLayer: RecipeLayer = {
    ...layer,
    designs: resolveStackedDesigns(layer.designs)
  };
  if (resolvedLayer.designs.fills !== undefined || resolvedLayer.designs.strokes !== undefined) {
    return generatePaintListLayer(canvas, resolvedLayer, layerIndex, seed, base);
  }
  const designs = resolvedLayer.designs;
  const frame = resolveLayerLayoutFrame(canvas, resolvedLayer);
  const streams = {
    position: createStream(seed, layerIndex, 'position'),
    size: createStream(seed, layerIndex, 'size'),
    fill: createStream(seed, layerIndex, 'fill'),
    stroke: createStream(seed, layerIndex, 'stroke'),
    rotate: createStream(seed, layerIndex, 'rotate'),
    line: createStream(seed, layerIndex, 'line')
  };
  const placementRandom =
    designs.placement === undefined ? undefined : createStream(seed, layerIndex, 'placement');
  let image: RgbaBuffer | undefined;
  let fit: ImageFit = 'cover';
  if (needsImage(designs)) {
    if (designs.image === undefined) {
      throw new RecipeError(
        designs.placement !== undefined
          ? 'placement requires designs.image'
          : designs.tone !== undefined
            ? 'tone requires designs.image'
            : 'fill or stroke basis "pixel" requires designs.image'
      );
    }
    try {
      image = decodePngDataUri(designs.image.source.uri);
    } catch (error) {
      throw new RecipeError((error as Error).message);
    }
    fit = designs.image.fit;
  }
  const sample = (x: number, y: number) =>
    image === undefined ? null : samplePixelColor(image, canvas, fit, x, y);
  const sampleRgba = (x: number, y: number) =>
    image === undefined ? null : samplePixelRgba(image, canvas, fit, x, y);

  const layerRotateDeg = layerTransformRotateDeg(resolvedLayer);
  const cx = frame.x + frame.width / 2;
  const cy = frame.y + frame.height / 2;
  // Non-zero layer rotate: generate over the AABB of the rotated frame so content
  // still covers the frame after rotation + clip (same approach as tessellate angle).
  const layoutFrame = layerRotateDeg === 0 ? frame : rotatedCoverageFrame(frame, layerRotateDeg);

  if (designs.layout.style === 'tessellate') {
    return tessellateLayer(
      canvas,
      designs,
      designs.layout.columns,
      designs.layout.jitter ?? 0,
      designs.layout.angle,
      layerRotateDeg,
      frame,
      layerIndex,
      seed,
      streams,
      sample,
      sampleRgba,
      base
    );
  }

  if (designs.layout.style === 'sierpinski') {
    return sierpinskiLayer(
      canvas,
      designs,
      designs.layout.depth,
      layerRotateDeg,
      frame,
      layoutFrame,
      layerIndex,
      seed,
      { fill: streams.fill, stroke: streams.stroke, line: streams.line },
      sample,
      sampleRgba,
      base
    );
  }

  const particle = flowParticles(designs.layout, layoutFrame, seed, layerIndex);
  const count =
    designs.layout.style === 'grid' ? designs.layout.rows * designs.layout.columns : designs.layout.count;

  // Created only for layers with fields; each field takes one `field`-stream salt.
  const fieldContext = resolveFieldSeeds(designs, layerIndex, seed);
  const sizeTarget = targetField(designs, fieldContext, 'size');
  const rotationTarget = targetField(designs, fieldContext, 'rotation');
  const colourTarget = targetField(designs, fieldContext, 'colour');
  const densityTarget = targetField(designs, fieldContext, 'density');

  const items: SceneItem[] = [];
  const skipCell = cellSkipper(designs.layout, seed, layerIndex);
  const placement = designs.placement;

  for (let index = 0; index < count; index += 1) {
    // One density draw per slot, whether or not it survives placement or is culled.
    // The field value itself is sampled later at the final (possibly relocated) centre.
    const skipped = skipCell();
    const densityDraw = densityTarget === undefined ? undefined : fieldContext?.random.float();
    const id = sceneItemId(seed, layerIndex, index);
    const pinned = resolveBaseItem(base, layerIndex, index);
    const traits = pinned?.traits;
    const lockPosition = traits?.has('position') === true;
    const lockSize = traits?.has('size') === true;
    const lockRotation = traits?.has('rotation') === true;
    const lockFill = traits?.has('fill') === true;
    const lockStroke = traits?.has('stroke') === true;
    const lockLine = traits?.has('line') === true;

    const advected = particle?.();
    let x: number;
    let y: number;
    if (lockPosition && pinned) {
      x = pinned.item.x;
      y = pinned.item.y;
    } else {
      const position = advected ?? resolvePosition(designs.layout, layoutFrame, index, streams.position);
      if (layerRotateDeg === 0) {
        x = position.x;
        y = position.y;
      } else {
        const rotated = rotatePointAbout(position.x, position.y, cx, cy, layerRotateDeg);
        x = rotated.x;
        y = rotated.y;
      }
    }

    const sampled = sample(x, y);
    // A locked size wins over a field. A size field replaces the random size draw
    // (so `seed:layerN:size` is untouched); otherwise the usual draw applies.
    const rawSize =
      lockSize && pinned
        ? pinned.item.size
        : sizeTarget !== undefined
          ? resolveFieldSize(sizeTarget.field, sizeTarget.seed, designs.size, canvas, x, y)
          : resolveSize(designs.size, canvas, streams.size);

    let stroke: string | null;
    if (lockStroke && pinned) {
      stroke = pinned.item.stroke;
    } else {
      stroke = resolveColor(designs.stroke, designs.palette, index, streams.stroke, sampled);
    }

    let sampledLine: number;
    if (lockLine && pinned) {
      sampledLine = pinned.item.lineWidth;
    } else {
      sampledLine = resolveLineWidth(designs.line, rawSize, canvas, streams.line);
    }
    let lineWidth = stroke === null ? 0 : sampledLine;

    let size: number;
    if (lockSize && pinned) {
      size = pinned.item.size;
    } else {
      size = Math.max(0, rawSize - (lineWidth / 2 + 2 * lineWidth * miterOverhangPerLineWidth));
    }

    // A locked rotation wins over a field. A rotation field sets the local angle in
    // degrees and replaces the random rotate draw (`seed:layerN:rotate` is untouched).
    // Layer transform.rotate then adds on top (item rotation in the rotated frame).
    const localRotation =
      lockRotation && pinned
        ? pinned.item.rotation
        : rotationTarget !== undefined
          ? resolveFieldRotation(rotationTarget.field, rotationTarget.seed, canvas, x, y)
          : advected && designs.layout.style === 'flow' && designs.layout.alignToTangent && !designs.rotate
            ? advected.rotation
            : resolveRotation(designs.rotate ?? { basis: 'defined', value: 0 }, index, streams.rotate);
    const rotation = lockRotation && pinned ? localRotation : localRotation + layerRotateDeg;

    let fill: string | null;
    if (lockFill && pinned) {
      fill = pinned.item.fill;
    } else {
      fill = resolveFill(designs.fill, designs.palette, index, streams.fill, designs.stroke, stroke, sampled);
    }

    // Sampled at the same pre-placement centre as size and rotation, then applied
    // to the final fill below (placement may re-sample a pixel fill).
    const fieldLightness =
      colourTarget === undefined || lockFill
        ? undefined
        : resolveFieldColour(colourTarget.field, colourTarget.seed, canvas, x, y);

    // Locked position skips placement skip/retry (and its placement-stream draws).
    if (!lockPosition && placement !== undefined && placementRandom !== undefined) {
      const sampleMode: PlacementSample = placement.sample ?? 'centroid';
      let matched = placementConditionMatches(
        sampleRgba,
        placement.when,
        placementSamplePoints(x, y, size, rotation, sampleMode)
      );
      let relocated = false;
      if (matched && placement.action === 'retry') {
        const attempts = placement.maxAttempts ?? 4;
        for (let attempt = 0; attempt < attempts; attempt += 1) {
          const nextLocalX = layoutFrame.x + placementRandom.range(0, layoutFrame.width);
          const nextLocalY = layoutFrame.y + placementRandom.range(0, layoutFrame.height);
          const next =
            layerRotateDeg === 0
              ? { x: nextLocalX, y: nextLocalY }
              : rotatePointAbout(nextLocalX, nextLocalY, cx, cy, layerRotateDeg);
          if (
            !placementConditionMatches(
              sampleRgba,
              placement.when,
              placementSamplePoints(next.x, next.y, size, rotation, sampleMode)
            )
          ) {
            x = next.x;
            y = next.y;
            matched = false;
            relocated = true;
            break;
          }
        }
      }
      if (matched) continue;
      if (relocated && (designs.fill.basis === 'pixel' || designs.stroke.basis === 'pixel')) {
        const resampled = sample(x, y);
        if (designs.stroke.basis === 'pixel' && !lockStroke) {
          stroke = resampled;
          lineWidth = stroke === null ? 0 : sampledLine;
        }
        if (designs.fill.basis === 'pixel' && !lockFill) fill = resampled;
      }
    }

    // Density is a post-placement cull at the final centre. A pinned item with a
    // locked position is the presence hook, so density never removes it.
    if (skipped && !(lockPosition && pinned)) continue;
    if (
      densityTarget !== undefined &&
      densityDraw !== undefined &&
      !(lockPosition && pinned) &&
      densitySkips(densityTarget.field, densityTarget.seed, canvas, x, y, densityDraw)
    ) {
      continue;
    }

    // A locked fill wins over a colour field, like locked size and rotation.
    if (fieldLightness !== undefined) {
      fill = applyFieldColour(fill, fieldLightness);
    }

    const toned = applyTone(designs, fill, stroke, sampleRgba(x, y));
    items.push({
      ...designs.template,
      layer: layerIndex,
      id,
      x,
      y,
      size,
      rotation,
      fill: toned.fill,
      stroke: toned.stroke,
      lineWidth
    });
  }

  return items;
}

interface SierpinskiVertex {
  x: number;
  y: number;
}

interface SierpinskiCell {
  x: number;
  y: number;
  size: number;
}

function sierpinskiMidpoint(a: SierpinskiVertex, b: SierpinskiVertex): SierpinskiVertex {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Largest point-up equilateral triangle whose bounding box is centered in `frame`. */
function rootSierpinskiTriangle(frame: LayoutFrame): {
  top: SierpinskiVertex;
  bl: SierpinskiVertex;
  br: SierpinskiVertex;
} {
  const side = Math.min(frame.width, (frame.height * 2) / Math.sqrt(3));
  const height = (side * Math.sqrt(3)) / 2;
  const cx = frame.x + frame.width / 2;
  const topY = frame.y + (frame.height - height) / 2;
  return {
    top: { x: cx, y: topY },
    bl: { x: cx - side / 2, y: topY + height },
    br: { x: cx + side / 2, y: topY + height }
  };
}

/**
 * Depth-first leaf cells: top, bottom-left, bottom-right. Midpoints are averages of the
 * parent vertices so shared edges keep identical endpoints.
 */
function collectSierpinskiCells(
  top: SierpinskiVertex,
  bl: SierpinskiVertex,
  br: SierpinskiVertex,
  depth: number,
  out: SierpinskiCell[]
): void {
  if (depth === 0) {
    const dx = br.x - bl.x;
    const dy = br.y - bl.y;
    out.push({
      x: (top.x + bl.x + br.x) / 3,
      y: (top.y + bl.y + br.y) / 3,
      size: Math.hypot(dx, dy)
    });
    return;
  }
  const midTopBl = sierpinskiMidpoint(top, bl);
  const midTopBr = sierpinskiMidpoint(top, br);
  const midBlBr = sierpinskiMidpoint(bl, br);
  collectSierpinskiCells(top, midTopBl, midTopBr, depth - 1, out);
  collectSierpinskiCells(midTopBl, bl, midBlBr, depth - 1, out);
  collectSierpinskiCells(midTopBr, midBlBr, br, depth - 1, out);
}

function sierpinskiCellsForFrame(frame: LayoutFrame, depth: number): SierpinskiCell[] {
  const root = rootSierpinskiTriangle(frame);
  const cells: SierpinskiCell[] = [];
  collectSierpinskiCells(root.top, root.bl, root.br, depth, cells);
  return cells;
}

/**
 * Classic Sierpinski gasket over the layout frame (engine 2.22.0). Fixes size and
 * rotation; colour and density fields still apply. No position/size/rotate draws.
 */
function sierpinskiLayer(
  canvas: Canvas,
  designs: RecipeDesigns,
  depth: number,
  layerRotateDeg: number,
  frame: LayoutFrame,
  layoutFrame: LayoutFrame,
  layerIndex: number,
  seed: string,
  streams: { fill: RandomStream; stroke: RandomStream; line: RandomStream },
  sample: (x: number, y: number) => string | null,
  sampleRgba: (x: number, y: number) => RgbaPixel | null,
  base: BaseLockContext | undefined
): SceneItem[] {
  const cells = sierpinskiCellsForFrame(layoutFrame, depth);
  const cx = frame.x + frame.width / 2;
  const cy = frame.y + frame.height / 2;
  const items: SceneItem[] = [];
  const skipCell = cellSkipper(designs.layout, seed, layerIndex);
  const fieldContext =
    hasFieldTarget(designs, 'colour') || hasFieldTarget(designs, 'density')
      ? resolveFieldSeeds(designs, layerIndex, seed)
      : undefined;
  const colourTarget = fieldContext === undefined ? undefined : targetField(designs, fieldContext, 'colour');
  const densityTarget =
    fieldContext === undefined ? undefined : targetField(designs, fieldContext, 'density');

  for (let index = 0; index < cells.length; index += 1) {
    const skipped = skipCell();
    const densityDraw = densityTarget === undefined ? undefined : fieldContext?.random.float();
    const id = sceneItemId(seed, layerIndex, index);
    const pinned = resolveBaseItem(base, layerIndex, index);
    const traits = pinned?.traits;
    const lockPosition = traits?.has('position') === true;
    const lockSize = traits?.has('size') === true;
    const lockRotation = traits?.has('rotation') === true;
    const lockFill = traits?.has('fill') === true;
    const lockStroke = traits?.has('stroke') === true;
    const lockLine = traits?.has('line') === true;

    const cell = cells[index]!;
    let x = cell.x;
    let y = cell.y;
    if (lockPosition && pinned) {
      x = pinned.item.x;
      y = pinned.item.y;
    } else if (layerRotateDeg !== 0) {
      const rotated = rotatePointAbout(cell.x, cell.y, cx, cy, layerRotateDeg);
      x = rotated.x;
      y = rotated.y;
    }

    const sampled = sample(x, y);
    const stroke =
      lockStroke && pinned
        ? pinned.item.stroke
        : resolveColor(designs.stroke, designs.palette, index, streams.stroke, sampled);
    const sampledLine =
      lockLine && pinned
        ? pinned.item.lineWidth
        : resolveLineWidth(designs.line, cell.size, canvas, streams.line);
    const lineWidth = stroke === null ? 0 : sampledLine;
    const size =
      lockSize && pinned
        ? pinned.item.size
        : Math.max(0, cell.size - (lineWidth / 2 + 2 * lineWidth * miterOverhangPerLineWidth));
    let fill =
      lockFill && pinned
        ? pinned.item.fill
        : resolveFill(designs.fill, designs.palette, index, streams.fill, designs.stroke, stroke, sampled);
    const rotation = lockRotation && pinned ? pinned.item.rotation : layerRotateDeg;

    const placement = designs.placement;
    if (
      !lockPosition &&
      placement !== undefined &&
      placementConditionMatches(
        sampleRgba,
        placement.when,
        placementSamplePoints(x, y, size, rotation, placement.sample ?? 'centroid')
      )
    ) {
      continue;
    }

    if (skipped && !(lockPosition && pinned)) continue;
    if (
      densityTarget !== undefined &&
      densityDraw !== undefined &&
      !(lockPosition && pinned) &&
      densitySkips(densityTarget.field, densityTarget.seed, canvas, x, y, densityDraw)
    ) {
      continue;
    }

    if (!lockFill && colourTarget !== undefined) {
      fill = applyFieldColour(fill, resolveFieldColour(colourTarget.field, colourTarget.seed, canvas, x, y));
    }

    const toned = applyTone(designs, fill, stroke, sampleRgba(x, y));
    items.push({
      ...designs.template,
      layer: layerIndex,
      id,
      x,
      y,
      size,
      rotation,
      fill: toned.fill,
      stroke: toned.stroke,
      lineWidth
    });
  }

  return items;
}

function sierpinskiPaintLayer(
  canvas: Canvas,
  designs: RecipeDesigns,
  depth: number,
  layerRotateDeg: number,
  frame: LayoutFrame,
  layoutFrame: LayoutFrame,
  layerIndex: number,
  seed: string,
  base: BaseLockContext | undefined,
  streamFor: (name: string) => RandomStream,
  singular: { fill: RandomStream; stroke: RandomStream; line: RandomStream },
  sample: (x: number, y: number) => string | null,
  sampleRgba: (x: number, y: number) => RgbaPixel | null
): SceneItem[] {
  const cells = sierpinskiCellsForFrame(layoutFrame, depth);
  const cx = frame.x + frame.width / 2;
  const cy = frame.y + frame.height / 2;
  const items: SceneItem[] = [];
  const skipCell = cellSkipper(designs.layout, seed, layerIndex);
  const fieldContext =
    hasFieldTarget(designs, 'colour') || hasFieldTarget(designs, 'density')
      ? resolveFieldSeeds(designs, layerIndex, seed)
      : undefined;
  const colourTarget = fieldContext === undefined ? undefined : targetField(designs, fieldContext, 'colour');
  const densityTarget =
    fieldContext === undefined ? undefined : targetField(designs, fieldContext, 'density');

  for (let index = 0; index < cells.length; index += 1) {
    const skipped = skipCell();
    const densityDraw = densityTarget === undefined ? undefined : fieldContext?.random.float();
    const id = sceneItemId(seed, layerIndex, index);
    const pinned = resolveBaseItem(base, layerIndex, index);
    const traits = pinned?.traits;
    const lockPosition = traits?.has('position') === true;
    const lockSize = traits?.has('size') === true;
    const lockRotation = traits?.has('rotation') === true;
    const lockFill = traits?.has('fill') === true && designs.fills === undefined;
    const lockStroke = traits?.has('stroke') === true && designs.strokes === undefined;
    const lockLine = traits?.has('line') === true && designs.strokes === undefined;

    const cell = cells[index]!;
    let x = cell.x;
    let y = cell.y;
    if (lockPosition && pinned) {
      x = pinned.item.x;
      y = pinned.item.y;
    } else if (layerRotateDeg !== 0) {
      const rotated = rotatePointAbout(cell.x, cell.y, cx, cy, layerRotateDeg);
      x = rotated.x;
      y = rotated.y;
    }

    const stack = resolvePaintStack(
      designs,
      index,
      cell.size,
      canvas,
      sample(x, y),
      streamFor,
      singular,
      pinned
        ? {
            lockFill,
            lockStroke,
            lockLine,
            fill: pinned.item.fill,
            stroke: pinned.item.stroke,
            lineWidth: pinned.item.lineWidth
          }
        : undefined
    );
    const size =
      lockSize && pinned ? pinned.item.size : strokeFitSize(cell.size, widestStroke(stack.strokes));
    const rotation = lockRotation && pinned ? pinned.item.rotation : layerRotateDeg;
    const placement = designs.placement;
    if (
      !lockPosition &&
      placement !== undefined &&
      placementConditionMatches(
        sampleRgba,
        placement.when,
        placementSamplePoints(x, y, size, rotation, placement.sample ?? 'centroid')
      )
    ) {
      continue;
    }
    if (skipped && !(lockPosition && pinned)) continue;
    if (
      densityTarget !== undefined &&
      densityDraw !== undefined &&
      !(lockPosition && pinned) &&
      densitySkips(densityTarget.field, densityTarget.seed, canvas, x, y, densityDraw)
    ) {
      continue;
    }
    if (!lockFill && colourTarget !== undefined) {
      applyFieldToFills(stack.fills, resolveFieldColour(colourTarget.field, colourTarget.seed, canvas, x, y));
    }
    applyToneToStack(designs, stack.fills, stack.strokes, sampleRgba(x, y));
    items.push(
      stackItem(
        { ...designs.template, layer: layerIndex, id, x, y, size, rotation },
        stack.fills,
        stack.strokes,
        false
      )
    );
  }
  return items;
}

/**
 * Edge-to-edge lattice over the layout frame: side s = 2·frame.width/columns, row height h = s·√3/2,
 * rows = ceil(frame.height/h), centres at x = k·s/2 for k in [0, columns]. (k + r) even points up
 * (centroid 2h/3 below the row top), odd points down (h/3). Row-major; no position, size, or rotate
 * draws unless `jitter` is greater than 0, which blends the centre toward seeded random points.
 */
function tessellateLayer(
  canvas: Canvas,
  designs: RecipeDesigns,
  columns: number,
  jitter: number,
  angle: Rotation | undefined,
  layerRotateDeg: number,
  frame: LayoutFrame,
  layerIndex: number,
  seed: string,
  streams: { position: RandomStream; fill: RandomStream; stroke: RandomStream; line: RandomStream },
  sample: (x: number, y: number) => string | null,
  sampleRgba: (x: number, y: number) => RgbaPixel | null,
  base: BaseLockContext | undefined
): SceneItem[] {
  const side = (2 * frame.width) / columns;
  const rowHeight = (side * Math.sqrt(3)) / 2;
  // Layer transform.rotate adds to tessellate layout.angle (PAT-251).
  const angleDeg = normalizeDegrees((angle === undefined ? 0 : toDegrees(angle)) + layerRotateDeg);
  const cx = frame.x + frame.width / 2;
  const cy = frame.y + frame.height / 2;

  // Angle 0 keeps the exact 2.8.0 lattice origin and column count for byte identity.
  let originX = frame.x;
  let originY = frame.y;
  let colSteps = columns;
  let rows = Math.ceil(frame.height / rowHeight);
  if (angleDeg !== 0) {
    const coverRad = (angleDeg * Math.PI) / 180;
    const coverCos = Math.abs(Math.cos(coverRad));
    const coverSin = Math.abs(Math.sin(coverRad));
    const coverWidth = frame.width * coverCos + frame.height * coverSin;
    const coverHeight = frame.width * coverSin + frame.height * coverCos;
    originX = cx - coverWidth / 2;
    originY = cy - coverHeight / 2;
    colSteps = Math.ceil(coverWidth / (side / 2) - 1e-12);
    rows = Math.ceil(coverHeight / rowHeight - 1e-12);
  }

  const rotRad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rotRad);
  const sin = Math.sin(rotRad);
  const items: SceneItem[] = [];
  const skipCell = cellSkipper(designs.layout, seed, layerIndex);

  // Tessellate fixes size and rotation, so only colour and density fields apply
  // here. Salts are drawn only when one of those exists; size/rotation-only
  // tessellate recipes keep the exact field-free path.
  const fieldContext =
    hasFieldTarget(designs, 'colour') || hasFieldTarget(designs, 'density')
      ? resolveFieldSeeds(designs, layerIndex, seed)
      : undefined;
  const colourTarget = fieldContext === undefined ? undefined : targetField(designs, fieldContext, 'colour');
  const densityTarget =
    fieldContext === undefined ? undefined : targetField(designs, fieldContext, 'density');

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column <= colSteps; column += 1) {
      // One density draw per slot, even when placement skips the slot or the cull drops it.
      const skipped = skipCell();
      const densityDraw = densityTarget === undefined ? undefined : fieldContext?.random.float();
      const index = row * (colSteps + 1) + column;
      const id = sceneItemId(seed, layerIndex, index);
      const pinned = resolveBaseItem(base, layerIndex, index);
      const traits = pinned?.traits;
      const lockPosition = traits?.has('position') === true;
      const lockSize = traits?.has('size') === true;
      const lockRotation = traits?.has('rotation') === true;
      const lockFill = traits?.has('fill') === true;
      const lockStroke = traits?.has('stroke') === true;
      const lockLine = traits?.has('line') === true;

      const up = (column + row) % 2 === 0;
      const cellX = originX + (column * side) / 2;
      const cellY = originY + row * rowHeight + (up ? (2 * rowHeight) / 3 : rowHeight / 3);
      let latticeX = cellX;
      let latticeY = cellY;
      if (angleDeg !== 0) {
        const dx = cellX - cx;
        const dy = cellY - cy;
        // Screen-space "clockwise from up" matches designs.rotate / compass (N=0).
        latticeX = cx + dx * cos - dy * sin;
        latticeY = cy + dx * sin + dy * cos;
      }
      let x = latticeX;
      let y = latticeY;
      if (lockPosition && pinned) {
        x = pinned.item.x;
        y = pinned.item.y;
      } else if (jitter > 0) {
        // Blend the stable cell centre toward a seeded random point in the frame.
        // The cell index (and therefore scene item id) does not change.
        const randomX = frame.x + streams.position.range(0, frame.width);
        const randomY = frame.y + streams.position.range(0, frame.height);
        if (jitter === 1) {
          x = randomX;
          y = randomY;
        } else {
          x = latticeX + jitter * (randomX - latticeX);
          y = latticeY + jitter * (randomY - latticeY);
        }
      }

      const sampled = sample(x, y);
      const stroke =
        lockStroke && pinned
          ? pinned.item.stroke
          : resolveColor(designs.stroke, designs.palette, index, streams.stroke, sampled);
      const sampledLine =
        lockLine && pinned
          ? pinned.item.lineWidth
          : resolveLineWidth(designs.line, side, canvas, streams.line);
      const lineWidth = stroke === null ? 0 : sampledLine;
      const size =
        lockSize && pinned
          ? pinned.item.size
          : Math.max(0, side - (lineWidth / 2 + 2 * lineWidth * miterOverhangPerLineWidth));
      let fill =
        lockFill && pinned
          ? pinned.item.fill
          : resolveFill(designs.fill, designs.palette, index, streams.fill, designs.stroke, stroke, sampled);
      const rotation = lockRotation && pinned ? pinned.item.rotation : (up ? 0 : 180) + angleDeg;

      const placement = designs.placement;
      if (
        !lockPosition &&
        placement !== undefined &&
        placementConditionMatches(
          sampleRgba,
          placement.when,
          placementSamplePoints(x, y, size, rotation, placement.sample ?? 'centroid')
        )
      ) {
        continue;
      }

      // Density is a post-placement cull at the final centre. A pinned item with
      // a locked position is the presence hook, so density never removes it.
      if (skipped && !(lockPosition && pinned)) continue;
      if (
        densityTarget !== undefined &&
        densityDraw !== undefined &&
        !(lockPosition && pinned) &&
        densitySkips(densityTarget.field, densityTarget.seed, canvas, x, y, densityDraw)
      ) {
        continue;
      }

      // A locked fill wins over a colour field, like locked size and rotation.
      if (!lockFill && colourTarget !== undefined) {
        fill = applyFieldColour(
          fill,
          resolveFieldColour(colourTarget.field, colourTarget.seed, canvas, x, y)
        );
      }

      const toned = applyTone(designs, fill, stroke, sampleRgba(x, y));
      // PAT-121: cover shared edges with a same-colour hairline. Size was already
      // computed with no stroke-fit (stroke was null), so the tile still fills its
      // cell; the stroke only overlaps neighbours. A user-set stroke keeps lineWidth.
      const seamHairline = toned.stroke === null && toned.fill !== null;
      items.push({
        ...designs.template,
        layer: layerIndex,
        id,
        x,
        y,
        size,
        rotation,
        fill: toned.fill,
        stroke: seamHairline ? toned.fill : toned.stroke,
        lineWidth: seamHairline ? TESSELLATE_SEAM_HAIRLINE_PX : lineWidth
      });
    }
  }

  return items;
}

/**
 * After colours resolve (and after placement), sample the centre. Condition false or
 * no-sample → unchanged. True → shift targeted non-null colours in OKLCH L only.
 * match-stroke already bound against the untoned stroke.
 */
function applyTone(
  designs: RecipeDesigns,
  fill: string | null,
  stroke: string | null,
  pixel: RgbaPixel | null
): { fill: string | null; stroke: string | null } {
  const tone = designs.tone;
  if (tone === undefined || !pixelConditionMatches(pixel, tone.when) || pixel === null) {
    return { fill, stroke };
  }
  const pixelL = srgb8ToOklab(pixel).l;
  let nextFill = fill;
  let nextStroke = stroke;
  for (const target of tone.targets) {
    if (target === 'fill' && nextFill !== null) {
      nextFill = applyToneHex(nextFill, tone.mode, tone.amount, pixelL);
    }
    if (target === 'stroke' && nextStroke !== null) {
      nextStroke = applyToneHex(nextStroke, tone.mode, tone.amount, pixelL);
    }
  }
  return { fill: nextFill, stroke: nextStroke };
}

function resolvePosition(
  layout: RecipeDesigns['layout'],
  frame: LayoutFrame,
  index: number,
  random: RandomStream
): { x: number; y: number } {
  if (layout.style === 'grid') {
    const stepX = frame.width / (layout.columns - 1);
    const stepY = frame.height / (layout.rows - 1);
    const cellX = frame.x + (index % layout.columns) * stepX;
    const cellY = frame.y + Math.floor(index / layout.columns) * stepY;
    const jitter = layout.jitter ?? 0;
    if (jitter === 0) return { x: cellX, y: cellY };
    // Blend the stable cell centre toward a seeded random point in the frame.
    const randomX = frame.x + random.range(0, frame.width);
    const randomY = frame.y + random.range(0, frame.height);
    if (jitter === 1) return { x: randomX, y: randomY };
    return {
      x: cellX + jitter * (randomX - cellX),
      y: cellY + jitter * (randomY - cellY)
    };
  }
  return {
    x: frame.x + random.range(0, frame.width),
    y: frame.y + random.range(0, frame.height)
  };
}

function resolveSize(size: RecipeDesigns['size'], canvas: Canvas, random: RandomStream): number {
  return sizeToCanvasPixels(random.range(size.min, size.max), size, canvas);
}

/**
 * Recipe-unit width before format and basis. A fixed number draws nothing.
 * A `{ min, max }` range draws one uniform sample from `seed:layerN:line` ([min, max), same as size).
 * Position and field modulators replace this sampler; format, basis, and stroke-fit stay in `resolveLineWidth`.
 */
interface LineWidthSampler {
  uniform(min: number, max: number): number;
}

function sampleLineWidth(line: RecipeDesigns['line'], sampler: LineWidthSampler): number {
  if (typeof line.width === 'number') return line.width;
  return sampler.uniform(line.width.min, line.width.max);
}

function resolveLineWidth(
  line: RecipeDesigns['line'],
  size: number,
  canvas: Canvas,
  random: RandomStream
): number {
  const width = sampleLineWidth(line, { uniform: (min, max) => random.range(min, max) });
  if (line.format === 'pixel') return width;
  const basisLength = { size, 'canvas-width': canvas.width, 'canvas-height': canvas.height }[line.basis];
  return (width / 100) * basisLength;
}

/** Runtime palette slot: plain hex or `{ color, weight }` (PAT-90). Frozen with 2.22.0. */
type PaletteEntry = string | { color: string; weight: number };

function asPaletteEntries(palette: readonly string[]): readonly PaletteEntry[] {
  return palette as unknown as readonly PaletteEntry[];
}

function normalizePaletteEntries(palette: readonly PaletteEntry[]): Array<{ color: string; weight: number }> {
  return palette.map((entry) =>
    typeof entry === 'string' ? { color: entry, weight: 1 } : { color: entry.color, weight: entry.weight }
  );
}

function paletteEntryColors(palette: readonly PaletteEntry[]): string[] {
  return normalizePaletteEntries(palette).map((entry) => entry.color);
}

/**
 * Weighted pick with one already-drawn unit float in [0, 1).
 * Equal weights match `items[Math.floor(u * items.length)]` from 2.12.0.
 */
function pickWeightedPaletteColor(
  palette: readonly PaletteEntry[],
  unitFloat: number,
  skipWeight = 0
): string | null {
  const entries = normalizePaletteEntries(palette);
  const totalWeight = entries.reduce((sum, entry) => sum + entry.weight, 0);
  let cursor = unitFloat * (totalWeight + skipWeight);
  for (const entry of entries) {
    cursor -= entry.weight;
    if (cursor < 0) return entry.color;
  }
  return skipWeight > 0 ? null : entries[entries.length - 1]!.color;
}

function resolveColor(
  design: ColorDesign,
  palette: string[],
  index: number,
  random: RandomStream,
  sampled: string | null
): string | null {
  if (design.basis === 'pixel') return sampled;
  // One draw from this design's stream (fill or stroke), and only for this basis.
  if (design.basis === 'range') return interpolateRangeHex(design.from, design.to, random.float());
  const entries = asPaletteEntries(palette);
  const colors = paletteEntryColors(entries);
  switch (design.basis) {
    case 'none':
      return null;
    case 'defined':
      return design.color;
    case 'random':
      return `#${random.int(0, 0xffffff).toString(16).padStart(6, '0')}`;
    case 'palette-selected':
      return colors[0]!;
    case 'palette-random':
      // One float — equal weights match random.pick(hex[]) from 2.12.0.
      return pickWeightedPaletteColor(entries, random.float(), design.skip ? (design.skipWeight ?? 1) : 0);
    case 'palette-loop':
    case 'palette-loop-reverse': {
      const length = colors.length + (design.skip ? 1 : 0);
      const slot = index % length;
      return colors[design.basis === 'palette-loop' ? slot : length - 1 - slot] ?? null;
    }
  }
}

function normalizeHex(color: string): string {
  return color.toLowerCase();
}

function resolveFill(
  design: FillDesign,
  palette: string[],
  index: number,
  random: RandomStream,
  strokeDesign: ColorDesign,
  stroke: string | null,
  sampled: string | null
): string | null {
  if (design.basis === 'match-stroke') {
    if (stroke === null) return null;
    // A range stroke is a new hex almost every triangle. Membership in `colors`
    // never hits it, which is why 1.7.0 painted hollow outlines. Copy the sample.
    // Discrete bases still fill only when the hex is listed. No fill-stream draw.
    if (strokeDesign.basis === 'range') return stroke;
    const allowed = new Set(design.colors.map(normalizeHex));
    return allowed.has(normalizeHex(stroke)) ? stroke : null;
  }
  return resolveColor(design, palette, index, random, sampled);
}

function toDegrees(value: Rotation): number {
  return typeof value === 'number' ? value : compassDegrees[value];
}

function resolveRotation(rotate: RecipeDesigns['rotate'], index: number, random: RandomStream): number {
  switch (rotate.basis) {
    case 'defined':
      return toDegrees(rotate.value);
    case 'random':
      return random.range(rotate.min, rotate.max);
    case 'values-random':
      return toDegrees(random.pick(rotate.values));
    case 'values-loop':
      return toDegrees(rotate.values[index % rotate.values.length]!);
    case 'values-loop-reverse':
      return toDegrees(rotate.values[rotate.values.length - 1 - (index % rotate.values.length)]!);
  }
}

type FlowLayout = Extract<RecipeDesigns['layout'], { style: 'flow' }>;

function flowParticles(
  layout: RecipeDesigns['layout'],
  frame: LayoutFrame,
  seed: string,
  layerIndex: number
) {
  if (layout.style !== 'flow') return;
  const random = createStream(seed, layerIndex, 'flow');
  const salt = String(random.float());
  const sample = flowSampler(layout.field, salt);
  const distance = layout.stepSize * layout.strength;
  const epsilon = 0.00001;
  // Central differences in normalized frame space. A flat field points east.
  function tangent(x: number, y: number) {
    const dx = sample(x, y - epsilon) - sample(x, y + epsilon);
    const dy = sample(x + epsilon, y) - sample(x - epsilon, y);
    const length = Math.hypot(dx, dy);
    return length < 1e-12 ? { dx: 1, dy: 0 } : { dx: dx / length, dy: dy / length };
  }
  function wrap(value: number) {
    return value - Math.floor(value);
  }
  return () => {
    let x = random.float(),
      y = random.float();
    for (let step = 0; step < layout.steps; step++) {
      const { dx, dy } = tangent(x, y);
      x = wrap(x + distance * dx);
      y = wrap(y + distance * dy);
    }
    const { dx, dy } = tangent(x, y);
    return {
      x: frame.x + x * frame.width,
      y: frame.y + y * frame.height,
      rotation: ((Math.atan2(dx * frame.width, -dy * frame.height) * 180) / Math.PI + 360) % 360
    };
  };
}

function flowSampler(field: FlowLayout['field'], salt: string) {
  const base = { target: 'rotation', range: { min: 0, max: 1 } } as const;
  const scalar: FieldDesign =
    field.type === 'radial'
      ? { ...base, type: 'radial', centre: field.center }
      : field.type === 'wave'
        ? { ...base, type: 'wave', angle: field.angle, frequency: field.scale, phase: 0 }
        : { ...base, ...field };
  return (x: number, y: number) => evaluateFieldV2_22_0(scalar, x, y, salt);
}
