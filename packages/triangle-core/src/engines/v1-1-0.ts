import type { ColorDesign, FillDesign, Recipe, RecipeDesigns, RecipeLayer } from '../recipe/parse-recipe.js';
import type { Scene, SceneItem } from '../scene.js';
import { createStream, type RandomStream } from './rng-v1-1-0.js';

/** Frozen engine 1.1.0 (match-stroke fill). Do not edit; new behavior belongs in a new engine file. */
export const ENGINE_V1_1_0 = '1.1.0';
const SCENE_V1_1_0 = 1;

type Canvas = Recipe['canvas'];
type Rotation = number | 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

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

export function generateV1_1_0(recipe: Recipe, seed: string): Scene {
  if (recipe.base !== undefined) {
    throw new Error(`engine ${ENGINE_V1_1_0} does not support base`);
  }
  return {
    sceneVersion: SCENE_V1_1_0,
    engineVersion: ENGINE_V1_1_0,
    schemaVersion: recipe.schemaVersion,
    seed,
    canvas: { ...recipe.canvas },
    items: recipe.layers.flatMap((layer, layerIndex) => generateLayer(recipe.canvas, layer, layerIndex, seed))
  };
}

function generateLayer(canvas: Canvas, layer: RecipeLayer, layerIndex: number, seed: string): SceneItem[] {
  const designs = layer.designs;
  if (designs.placement !== undefined) {
    throw new Error(`engine ${ENGINE_V1_1_0} does not support placement`);
  }
  if (designs.tone !== undefined) {
    throw new Error(`engine ${ENGINE_V1_1_0} does not support tone`);
  }
  const streams = {
    position: createStream(seed, layerIndex, 'position'),
    size: createStream(seed, layerIndex, 'size'),
    fill: createStream(seed, layerIndex, 'fill'),
    stroke: createStream(seed, layerIndex, 'stroke'),
    rotate: createStream(seed, layerIndex, 'rotate')
  };
  if (designs.layout.style === 'sierpinski') {
    throw new Error(`engine ${ENGINE_V1_1_0} does not support layout sierpinski`);
  }
  if (designs.layout.style === 'tessellate') {
    throw new Error(`engine ${ENGINE_V1_1_0} does not support layout tessellate`);
  }
  const count =
    designs.layout.style === 'grid' ? designs.layout.rows * designs.layout.columns : designs.layout.count;
  const items: SceneItem[] = [];

  for (let index = 0; index < count; index += 1) {
    const { x, y } = resolvePosition(designs.layout, canvas, index, streams.position);
    const rawSize = resolveSize(designs.size, canvas, streams.size);
    const stroke = resolveColor(designs.stroke, designs.palette, index, streams.stroke);
    const lineWidth = stroke === null ? 0 : resolveLineWidth(designs.line, rawSize, canvas);
    const size = Math.max(0, rawSize - (lineWidth / 2 + 2 * lineWidth * miterOverhangPerLineWidth));

    items.push({
      shape: designs.template.shape,
      layer: layerIndex,
      x,
      y,
      size,
      rotation: resolveRotation(designs.rotate, index, streams.rotate),
      fill: resolveFill(designs.fill, designs.palette, index, streams.fill, stroke),
      stroke,
      lineWidth
    });
  }

  return items;
}

function resolvePosition(
  layout: RecipeDesigns['layout'],
  canvas: Canvas,
  index: number,
  random: RandomStream
): { x: number; y: number } {
  if (layout.style === 'grid') {
    const stepX = canvas.width / (layout.columns - 1);
    const stepY = canvas.height / (layout.rows - 1);
    return { x: (index % layout.columns) * stepX, y: Math.floor(index / layout.columns) * stepY };
  }
  return { x: random.range(0, canvas.width), y: random.range(0, canvas.height) };
}

function resolveSize(size: RecipeDesigns['size'], canvas: Canvas, random: RandomStream): number {
  const value = random.range(size.min, size.max);
  if (size.format === 'pixel') return value;
  return (value / 100) * (size.basis === 'canvas-width' ? canvas.width : canvas.height);
}

function fixedLineWidth(line: RecipeDesigns['line']): number {
  if (typeof line.width !== 'number') {
    throw new Error(`engine ${ENGINE_V1_1_0} does not support line width range`);
  }
  return line.width;
}

function resolveLineWidth(line: RecipeDesigns['line'], size: number, canvas: Canvas): number {
  const width = fixedLineWidth(line);
  if (line.format === 'pixel') return width;
  const basisLength = { size, 'canvas-width': canvas.width, 'canvas-height': canvas.height }[line.basis];
  return (width / 100) * basisLength;
}

function resolveColor(
  design: ColorDesign,
  palette: string[],
  index: number,
  random: RandomStream
): string | null {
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
    case 'pixel':
      throw new Error(`engine ${ENGINE_V1_1_0} does not support color basis pixel`);
    case 'range':
      throw new Error(`engine ${ENGINE_V1_1_0} does not support color basis range`);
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
  stroke: string | null
): string | null {
  if (design.basis === 'match-stroke') {
    if (stroke === null) return null;
    const allowed = new Set(design.colors.map(normalizeHex));
    return allowed.has(normalizeHex(stroke)) ? stroke : null;
  }
  return resolveColor(design, palette, index, random);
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
