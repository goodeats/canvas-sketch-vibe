import { decodePngDataUri, type RgbaBuffer } from '../image/png-data-uri.js';
import {
  type ColorDesign,
  type FillDesign,
  type Recipe,
  type RecipeDesigns,
  RecipeError,
  type RecipeLayer
} from '../recipe/parse-recipe.js';
import {
  type LockTrait,
  parseSceneItemId,
  type Scene,
  type SceneItem,
  type SceneLayer,
  sceneItemId,
  sceneItemSlotKey
} from '../scene.js';
import { applyToneHex, interpolateRangeHex } from './color-v2-4-0.js';
import { type ImageFit, samplePixelColor } from './image-v1-4-0.js';
import { type RgbaPixel, samplePixelRgba } from './image-v2-4-0.js';
import { pixelConditionMatches, srgb8ToOklab } from './pixel-condition-v2-4-0.js';
import { createStream, type RandomStream } from './rng-v2-4-0.js';

/**
 * Frozen engine 2.4.0. Same as 2.3.0 plus placement follow-ups (PAT-132):
 * optional `placement.sample` (`centroid` | `vertices` | `all`), and contain-fit
 * letterbox samples as transparent alpha 0. Absent `sample` keeps centroid-only
 * matching. Recipes without placement (and without relying on letterbox
 * no-sample) stay byte-identical to 2.3.0. Do not edit; new behavior belongs in
 * a new engine file.
 *
 * Tone runs after colours resolve and after placement, uses the PAT-116 sampler and
 * condition grammar, shifts OKLCH L only, and draws no RNG. match-stroke binds against
 * the untoned stroke, then tone applies.
 *
 * Stream rule (skip): a locked trait does not call its RNG stream for that item.
 * Streams are independent per trait (`position`, `size`, `fill`, `stroke`, `rotate`,
 * `line`, `placement`), so locking one never advances another. Within a locked
 * trait's stream, only unlocked slots consume draws, in generation order.
 */
export const ENGINE_V2_4_0 = '2.4.0';
const SCENE_V2_4_0 = 1;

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

function sceneLayers(recipe: Recipe): SceneLayer[] | undefined {
  if (recipe.layers.length === 1 && recipe.layers.every(isDefaultStyle)) return undefined;
  return recipe.layers.map((layer, index) => ({
    index,
    ...(layer.name === undefined ? {} : { name: layer.name }),
    opacity: layerOpacity(layer),
    blend: layerBlend(layer)
  }));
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

export function generateV2_4_0(recipe: Recipe, seed: string): Scene {
  const layers = sceneLayers(recipe);
  const base = buildBaseLock(recipe.base);
  return {
    sceneVersion: SCENE_V2_4_0,
    engineVersion: ENGINE_V2_4_0,
    schemaVersion: recipe.schemaVersion,
    seed,
    canvas: { ...recipe.canvas },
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
  return designs.fill.basis === 'pixel' || designs.stroke.basis === 'pixel';
}

function needsImage(designs: RecipeDesigns): boolean {
  return needsPixel(designs) || designs.placement !== undefined || designs.tone !== undefined;
}

function generateLayer(
  canvas: Canvas,
  layer: RecipeLayer,
  layerIndex: number,
  seed: string,
  base: BaseLockContext | undefined
): SceneItem[] {
  const designs = layer.designs;
  const frame = resolveLayerLayoutFrame(canvas, layer);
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

  if (designs.layout.style === 'sierpinski') {
    throw new Error(`engine ${ENGINE_V2_4_0} does not support layout sierpinski`);
  }
  if (designs.layout.style === 'tessellate') {
    return tessellateLayer(
      canvas,
      designs,
      designs.layout.columns,
      frame,
      layerIndex,
      seed,
      streams,
      sample,
      sampleRgba,
      base
    );
  }
  const count =
    designs.layout.style === 'grid' ? designs.layout.rows * designs.layout.columns : designs.layout.count;

  const items: SceneItem[] = [];
  const placement = designs.placement;

  for (let index = 0; index < count; index += 1) {
    const id = sceneItemId(seed, layerIndex, index);
    const pinned = resolveBaseItem(base, layerIndex, index);
    const traits = pinned?.traits;
    const lockPosition = traits?.has('position') === true;
    const lockSize = traits?.has('size') === true;
    const lockRotation = traits?.has('rotation') === true;
    const lockFill = traits?.has('fill') === true;
    const lockStroke = traits?.has('stroke') === true;
    const lockLine = traits?.has('line') === true;

    let x: number;
    let y: number;
    if (lockPosition && pinned) {
      x = pinned.item.x;
      y = pinned.item.y;
    } else {
      const position = resolvePosition(designs.layout, frame, index, streams.position);
      x = position.x;
      y = position.y;
    }

    const sampled = sample(x, y);
    const rawSize = lockSize && pinned ? pinned.item.size : resolveSize(designs.size, canvas, streams.size);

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

    const rotation =
      lockRotation && pinned ? pinned.item.rotation : resolveRotation(designs.rotate, index, streams.rotate);

    let fill: string | null;
    if (lockFill && pinned) {
      fill = pinned.item.fill;
    } else {
      fill = resolveFill(designs.fill, designs.palette, index, streams.fill, designs.stroke, stroke, sampled);
    }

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
          const nextX = frame.x + placementRandom.range(0, frame.width);
          const nextY = frame.y + placementRandom.range(0, frame.height);
          if (
            !placementConditionMatches(
              sampleRgba,
              placement.when,
              placementSamplePoints(nextX, nextY, size, rotation, sampleMode)
            )
          ) {
            x = nextX;
            y = nextY;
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

    const toned = applyTone(designs, fill, stroke, sampleRgba(x, y));
    items.push({
      shape: designs.template.shape,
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

/**
 * Edge-to-edge lattice over the layout frame: side s = 2·frame.width/columns, row height h = s·√3/2,
 * rows = ceil(frame.height/h), centres at x = k·s/2 for k in [0, columns]. (k + r) even points up
 * (centroid 2h/3 below the row top), odd points down (h/3). Row-major; no position, size, or rotate draws.
 */
function tessellateLayer(
  canvas: Canvas,
  designs: RecipeDesigns,
  columns: number,
  frame: LayoutFrame,
  layerIndex: number,
  seed: string,
  streams: { fill: RandomStream; stroke: RandomStream; line: RandomStream },
  sample: (x: number, y: number) => string | null,
  sampleRgba: (x: number, y: number) => RgbaPixel | null,
  base: BaseLockContext | undefined
): SceneItem[] {
  const side = (2 * frame.width) / columns;
  const rowHeight = (side * Math.sqrt(3)) / 2;
  const rows = Math.ceil(frame.height / rowHeight);
  const items: SceneItem[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      const index = row * (columns + 1) + column;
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
      let x = frame.x + (column * side) / 2;
      let y = frame.y + row * rowHeight + (up ? (2 * rowHeight) / 3 : rowHeight / 3);
      if (lockPosition && pinned) {
        x = pinned.item.x;
        y = pinned.item.y;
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
      const fill =
        lockFill && pinned
          ? pinned.item.fill
          : resolveFill(designs.fill, designs.palette, index, streams.fill, designs.stroke, stroke, sampled);
      const rotation = lockRotation && pinned ? pinned.item.rotation : up ? 0 : 180;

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

      const toned = applyTone(designs, fill, stroke, sampleRgba(x, y));
      items.push({
        shape: designs.template.shape,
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
    return {
      x: frame.x + (index % layout.columns) * stepX,
      y: frame.y + Math.floor(index / layout.columns) * stepY
    };
  }
  return {
    x: frame.x + random.range(0, frame.width),
    y: frame.y + random.range(0, frame.height)
  };
}

function resolveSize(size: RecipeDesigns['size'], canvas: Canvas, random: RandomStream): number {
  const value = random.range(size.min, size.max);
  if (size.format === 'pixel') return value;
  return (value / 100) * (size.basis === 'canvas-width' ? canvas.width : canvas.height);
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
  switch (design.basis) {
    case 'none':
      return null;
    case 'defined':
      return design.color;
    case 'random':
      return `#${random.int(0, 0xffffff).toString(16).padStart(6, '0')}`;
    case 'palette-selected':
      return palette[0]!;
    case 'palette-random':
      return random.pick(palette);
    case 'palette-loop':
      return palette[index % palette.length]!;
    case 'palette-loop-reverse':
      return palette[palette.length - 1 - (index % palette.length)]!;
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
