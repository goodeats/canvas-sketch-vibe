/** 9:16 — IG Story / vertical phone frame (sharp at 1080×1920). */
export const DEFAULT_CANVAS_WIDTH = 1080;
export const DEFAULT_CANVAS_HEIGHT = 1920;

export const DEFAULT_CANVAS_DIMENSIONS = {
  canvasWidth: DEFAULT_CANVAS_WIDTH,
  canvasHeight: DEFAULT_CANVAS_HEIGHT
} as const;

export const placementModes = {
  scatter: 'Scatter',
  burst: 'Burst',
  bands: 'Bands'
} as const;

/** How triangles are arranged on the canvas (pppaaattt layout style). */
export const layoutStyles = {
  random: 'Random',
  grid: 'Grid'
} as const;

/** How each triangle resolves its fill color (ported from pppaaattt fill basis). */
export const fillBases = {
  defined: 'Defined color',
  random: 'Random',
  paletteSelected: 'Palette first',
  paletteRandom: 'Palette random',
  paletteLoop: 'Palette loop',
  paletteLoopReverse: 'Palette loop reverse',
  pixel: 'Sampled pixel'
} as const;

/** How each triangle resolves its stroke color (ported from pppaaattt stroke basis). */
export const strokeBases = {
  defined: 'Defined color',
  random: 'Random',
  paletteSelected: 'Palette first',
  paletteRandom: 'Palette random',
  paletteLoop: 'Palette loop',
  paletteLoopReverse: 'Palette loop reverse',
  pixel: 'Sampled pixel'
} as const;

/** CSS object-fit modes for drawing a source image inside a layer frame box. */
export const imageFits = {
  fill: 'Fill',
  contain: 'Contain',
  cover: 'Cover',
  none: 'None',
  'scale-down': 'Scale down'
} as const;

export const sizeFormats = {
  pixel: 'Pixels',
  percent: 'Percent'
} as const;

/** Length used to convert percent sizes to pixels (pppaaattt size basis). */
export const sizeBases = {
  canvasWidth: 'Canvas width',
  canvasHeight: 'Canvas height',
  width: 'Layer width',
  height: 'Layer height'
} as const;

export const lineFormats = {
  pixel: 'Pixels',
  percent: 'Percent'
} as const;

/** Length used to convert percent line widths to pixels (pppaaattt line basis). */
export const lineBases = {
  size: 'Triangle size',
  canvasWidth: 'Canvas width',
  canvasHeight: 'Canvas height',
  width: 'Layer width',
  height: 'Layer height'
} as const;

/** Compass snap directions (also valid single-triangle rotate bases). */
export const compassDirections = {
  N: 'North',
  NE: 'Northeast',
  E: 'East',
  SE: 'Southeast',
  S: 'South',
  SW: 'Southwest',
  W: 'West',
  NW: 'Northwest'
} as const;

/** How each triangle resolves its Z rotation (ported from pppaaattt rotate basis). */
export const rotateBases = {
  defined: 'Defined angle',
  random: 'Random',
  N: 'North (0°)',
  NE: 'Northeast (45°)',
  E: 'East (90°)',
  SE: 'Southeast (135°)',
  S: 'South (180°)',
  SW: 'Southwest (225°)',
  W: 'West (270°)',
  NW: 'Northwest (315°)',
  visibleRandom: 'List random',
  visibleLoop: 'List loop',
  visibleLoopReverse: 'List loop reverse'
} as const;

export const sketchTypes = {
  triangleField: {
    label: 'Triangle Field',
    description: 'Default new-sketch preset: triangles scattered randomly across the canvas.',
    layered: false
  },
  layeredTriangleField: {
    label: 'Layered Triangle Field',
    description: 'A denser field with more depth, fog, and subtle motion.',
    layered: true
  },
  burstTriangleField: {
    label: 'Burst Triangle Field',
    description: 'Triangles radiate outward from the center in a brighter, poster-like composition.',
    layered: true
  },
  bandsTriangleField: {
    label: 'Bands Triangle Field',
    description: 'Triangles align into soft horizontal bands for a more graphic layout.',
    layered: false
  },
  imageTriangleMosaic: {
    label: 'Image Triangle Mosaic',
    description: 'Grid of equilateral triangles filled from a source image (pixel sampling).',
    layered: false
  }
} as const;

export const DEFAULT_IMAGE_FIT = 'cover' as const;
