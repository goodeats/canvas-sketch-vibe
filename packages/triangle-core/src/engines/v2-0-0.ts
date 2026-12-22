import {
  type ColorDesign,
  type FillDesign,
  type Recipe,
  type RecipeDesigns,
  RecipeError,
  type RecipeLayer
} from '../recipe/parse-recipe.js';
import type { Scene, SceneItem, SceneLayer } from '../scene.js';
import { interpolateRangeHex } from './color-v1-7-0.js';
import { type ImageFit, samplePixelColor } from './image-v1-4-0.js';
import { decodePngDataUri, type RgbaBuffer } from './png-v1-4-0.js';
import { createStream, type RandomStream } from './rng-v2-0-0.js';

/**
 * Frozen engine 2.0.0. Same as 1.7.0 except fill `match-stroke` copies a `range`
 * stroke onto every triangle. 1.7.0 only copied a stroke whose hex was in `colors`,
 * so an interpolated sample stayed `fill: null`. Discrete strokes still use `colors`.
 * Do not edit; new behavior belongs in a new engine file.
 */
export const ENGINE_V2_0_0 = '2.0.0';
const SCENE_V2_0_0 = 1;

type Canvas = Recipe['canvas'];
type Rotation = number | 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

/** Rectangle in canvas pixels that one layer's layout fills. */
interface LayoutFrame {
  x: number;
  y: number;
  width: number;
  height: number;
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

export function generateV2_0_0(recipe: Recipe, seed: string): Scene {
  if (recipe.base !== undefined) {
    throw new Error(`engine ${ENGINE_V2_0_0} does not support base`);
  }
  const layers = sceneLayers(recipe);
  return {
    sceneVersion: SCENE_V2_0_0,
    engineVersion: ENGINE_V2_0_0,
    schemaVersion: recipe.schemaVersion,
    seed,
    canvas: { ...recipe.canvas },
    ...(layers === undefined ? {} : { layers }),
    items: recipe.layers.flatMap((layer, layerIndex) => generateLayer(recipe.canvas, layer, layerIndex, seed))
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

function generateLayer(canvas: Canvas, layer: RecipeLayer, layerIndex: number, seed: string): SceneItem[] {
  const designs = layer.designs;
  if (designs.placement !== undefined) {
    throw new Error(`engine ${ENGINE_V2_0_0} does not support placement`);
  }
  if (designs.tone !== undefined) {
    throw new Error(`engine ${ENGINE_V2_0_0} does not support tone`);
  }
  const frame = resolveLayerLayoutFrame(canvas, layer);
  const streams = {
    position: createStream(seed, layerIndex, 'position'),
    size: createStream(seed, layerIndex, 'size'),
    fill: createStream(seed, layerIndex, 'fill'),
    stroke: createStream(seed, layerIndex, 'stroke'),
    rotate: createStream(seed, layerIndex, 'rotate'),
    line: createStream(seed, layerIndex, 'line')
  };
  let image: RgbaBuffer | undefined;
  let fit: ImageFit = 'cover';
  if (needsPixel(designs)) {
    if (designs.image === undefined) {
      throw new RecipeError('fill or stroke basis "pixel" requires designs.image');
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

  if (designs.layout.style === 'sierpinski') {
    throw new Error(`engine ${ENGINE_V2_0_0} does not support layout sierpinski`);
  }
  if (designs.layout.style === 'tessellate') {
    return tessellateLayer(canvas, designs, designs.layout.columns, frame, layerIndex, streams, sample);
  }
  const count =
    designs.layout.style === 'grid' ? designs.layout.rows * designs.layout.columns : designs.layout.count;

  const items: SceneItem[] = [];

  for (let index = 0; index < count; index += 1) {
    const { x, y } = resolvePosition(designs.layout, frame, index, streams.position);
    const sampled = image === undefined ? null : samplePixelColor(image, canvas, fit, x, y);
    const rawSize = resolveSize(designs.size, canvas, streams.size);
    const stroke = resolveColor(designs.stroke, designs.palette, index, streams.stroke, sampled);
    const sampledLine = resolveLineWidth(designs.line, rawSize, canvas, streams.line);
    const lineWidth = stroke === null ? 0 : sampledLine;
    const size = Math.max(0, rawSize - (lineWidth / 2 + 2 * lineWidth * miterOverhangPerLineWidth));

    items.push({
      shape: designs.template.shape,
      layer: layerIndex,
      x,
      y,
      size,
      rotation: resolveRotation(designs.rotate, index, streams.rotate),
      fill: resolveFill(designs.fill, designs.palette, index, streams.fill, designs.stroke, stroke, sampled),
      stroke,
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
  streams: { fill: RandomStream; stroke: RandomStream; line: RandomStream },
  sample: (x: number, y: number) => string | null
): SceneItem[] {
  const side = (2 * frame.width) / columns;
  const rowHeight = (side * Math.sqrt(3)) / 2;
  const rows = Math.ceil(frame.height / rowHeight);
  const items: SceneItem[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      const index = row * (columns + 1) + column;
      const up = (column + row) % 2 === 0;
      const x = frame.x + (column * side) / 2;
      const y = frame.y + row * rowHeight + (up ? (2 * rowHeight) / 3 : rowHeight / 3);
      const sampled = sample(x, y);
      const stroke = resolveColor(designs.stroke, designs.palette, index, streams.stroke, sampled);
      const sampledLine = resolveLineWidth(designs.line, side, canvas, streams.line);
      const lineWidth = stroke === null ? 0 : sampledLine;
      const size = Math.max(0, side - (lineWidth / 2 + 2 * lineWidth * miterOverhangPerLineWidth));

      items.push({
        shape: designs.template.shape,
        layer: layerIndex,
        x,
        y,
        size,
        rotation: up ? 0 : 180,
        fill: resolveFill(
          designs.fill,
          designs.palette,
          index,
          streams.fill,
          designs.stroke,
          stroke,
          sampled
        ),
        stroke,
        lineWidth
      });
    }
  }

  return items;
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
