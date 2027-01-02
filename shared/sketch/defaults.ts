import { DEFAULT_CANVAS_DIMENSIONS } from './constants.js';
import { seedSketchDesignRows } from './design-rows.js';
import { DEFAULT_EXPORT_SETTINGS } from './export.js';
import { createSketchLayer, DEFAULT_NEW_SKETCH_LAYER_ID } from './layers.js';
import { normalizePalette } from './palette.js';
import { DEFAULT_TEMPLATE_EXAMPLE_ID } from './template-selection.js';
import type {
  FillBasis,
  LayoutStyle,
  LineBasis,
  LineFormat,
  RotateBasis,
  RotationEntry,
  SizeBasis,
  SizeFormat,
  SketchDraft,
  SketchParams,
  SketchType,
  StrokeBasis
} from './types.js';

export const DEFAULT_FILL_BASIS: FillBasis = 'paletteLoop';
export const DEFAULT_STROKE_BASIS: StrokeBasis = 'defined';
export const DEFAULT_SIZE_FORMAT: SizeFormat = 'percent';
export const DEFAULT_LINE_FORMAT: LineFormat = 'percent';
export const DEFAULT_SIZE_BASIS: SizeBasis = 'canvasHeight';
export const DEFAULT_LINE_BASIS: LineBasis = 'size';
export const DEFAULT_ROTATE_BASIS: RotateBasis = 'random';
export const DEFAULT_LAYOUT_STYLE: LayoutStyle = 'random';
export const DEFAULT_ROTATIONS: RotationEntry[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export const DEFAULT_STROKE_LINE_PARAMS = {
  strokeBasis: DEFAULT_STROKE_BASIS,
  strokeColor: '#0f172a',
  lineWidth: 0,
  lineFormat: DEFAULT_LINE_FORMAT,
  lineBasis: DEFAULT_LINE_BASIS
} as const satisfies Pick<
  SketchParams,
  'strokeBasis' | 'strokeColor' | 'lineWidth' | 'lineFormat' | 'lineBasis'
>;

export const DEFAULT_TEMPLATE_SKETCH_PARAM = {
  templateExampleId: DEFAULT_TEMPLATE_EXAMPLE_ID
} as const satisfies Pick<SketchParams, 'templateExampleId'>;

export const AUTO_SKETCH_NAME_PATTERN = /^Sketch (\d{4}-\d{2}-\d{2}) #(\d+)$/;

export interface BuildDefaultSketchMetadataOptions {
  sketchCount: number;
  date?: Date;
}

export function formatSketchMetadataDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export function resolveNextSketchSequence(
  sketches: ReadonlyArray<{ name: string }>,
  date: Date = new Date()
): number {
  const dateLabel = formatSketchMetadataDate(date);
  let maxSequence = 0;

  for (const sketch of sketches) {
    const match = sketch.name.match(AUTO_SKETCH_NAME_PATTERN);
    if (!match || match[1] !== dateLabel) {
      continue;
    }

    maxSequence = Math.max(maxSequence, Number.parseInt(match[2], 10));
  }

  return maxSequence + 1;
}

export function buildDefaultSketchMetadata({
  sketchCount,
  date = new Date()
}: BuildDefaultSketchMetadataOptions): Pick<SketchDraft, 'name' | 'description'> {
  const dateLabel = formatSketchMetadataDate(date);

  return {
    name: `Sketch ${dateLabel} #${sketchCount}`,
    description: ''
  };
}

export interface BuildSketchDraftOptions {
  sketchCount?: number;
  date?: Date;
}

/** When changing triangleField defaults (or buildSketchDraft), run `npm run sync:default-new-sketch`. */
export function getDefaultSketchParams(type: SketchType): SketchParams {
  if (type === 'triangleField') {
    return {
      ...DEFAULT_CANVAS_DIMENSIONS,
      triangleCount: 72,
      layoutStyle: DEFAULT_LAYOUT_STYLE,
      layoutRows: 8,
      layoutColumns: 9,
      sizeMin: 2,
      sizeMax: 5,
      sizeFormat: DEFAULT_SIZE_FORMAT,
      sizeBasis: DEFAULT_SIZE_BASIS,
      spread: 1,
      depthMin: -120,
      depthMax: 120,
      rotationRange: 360,
      tiltRange: 0,
      rotateBasis: DEFAULT_ROTATE_BASIS,
      rotationValue: 0,
      rotations: [...DEFAULT_ROTATIONS],
      opacityMin: 0.95,
      opacityMax: 1,
      ambientLight: 1.2,
      keyLightIntensity: 1.8,
      fillLightIntensity: 0.9,
      driftSpeed: 0,
      palette: normalizePalette(['#f25f5c', '#ffe066', '#70c1b3', '#247ba0', '#b5179e'], []),
      fillBasis: DEFAULT_FILL_BASIS,
      ...DEFAULT_STROKE_LINE_PARAMS,
      backgroundTop: '#2c1d53',
      backgroundBottom: '#120f1c',
      accentColor: '#ffd6a5',
      fillColor: '#90caf9',
      fogNear: 700,
      fogFar: 1400,
      placementMode: 'scatter',
      bandCount: 5,
      ...DEFAULT_TEMPLATE_SKETCH_PARAM
    };
  }

  if (type === 'burstTriangleField') {
    return {
      ...DEFAULT_CANVAS_DIMENSIONS,
      triangleCount: 96,
      layoutStyle: DEFAULT_LAYOUT_STYLE,
      layoutRows: 8,
      layoutColumns: 12,
      sizeMin: 1.5,
      sizeMax: 7,
      sizeFormat: DEFAULT_SIZE_FORMAT,
      sizeBasis: DEFAULT_SIZE_BASIS,
      spread: 0.9,
      depthMin: -280,
      depthMax: 220,
      rotationRange: 360,
      tiltRange: 52,
      rotateBasis: DEFAULT_ROTATE_BASIS,
      rotationValue: 0,
      rotations: [...DEFAULT_ROTATIONS],
      opacityMin: 0.76,
      opacityMax: 1,
      ambientLight: 1.15,
      keyLightIntensity: 2,
      fillLightIntensity: 1.35,
      driftSpeed: 0.0012,
      palette: normalizePalette(['#ff006e', '#ffbe0b', '#3a86ff', '#8338ec', '#fb5607'], []),
      fillBasis: DEFAULT_FILL_BASIS,
      ...DEFAULT_STROKE_LINE_PARAMS,
      backgroundTop: '#3d1458',
      backgroundBottom: '#15091c',
      accentColor: '#ffe066',
      fillColor: '#4cc9f0',
      fogNear: 280,
      fogFar: 1040,
      placementMode: 'burst',
      bandCount: 5,
      ...DEFAULT_TEMPLATE_SKETCH_PARAM
    };
  }

  if (type === 'bandsTriangleField') {
    return {
      ...DEFAULT_CANVAS_DIMENSIONS,
      triangleCount: 78,
      layoutStyle: DEFAULT_LAYOUT_STYLE,
      layoutRows: 6,
      layoutColumns: 13,
      sizeMin: 1.25,
      sizeMax: 5.5,
      sizeFormat: DEFAULT_SIZE_FORMAT,
      sizeBasis: DEFAULT_SIZE_BASIS,
      spread: 1,
      depthMin: -160,
      depthMax: 120,
      rotationRange: 280,
      tiltRange: 24,
      rotateBasis: DEFAULT_ROTATE_BASIS,
      rotationValue: 0,
      rotations: [...DEFAULT_ROTATIONS],
      opacityMin: 0.82,
      opacityMax: 1,
      ambientLight: 1.3,
      keyLightIntensity: 1.4,
      fillLightIntensity: 0.7,
      driftSpeed: 0,
      palette: normalizePalette(['#111111', '#f94144', '#f8961e', '#f9c74f', '#90be6d', '#577590'], []),
      fillBasis: DEFAULT_FILL_BASIS,
      ...DEFAULT_STROKE_LINE_PARAMS,
      backgroundTop: '#f3efe2',
      backgroundBottom: '#d9d1c2',
      accentColor: '#ffffff',
      fillColor: '#7aa6ff',
      fogNear: 700,
      fogFar: 1500,
      placementMode: 'bands',
      bandCount: 6,
      ...DEFAULT_TEMPLATE_SKETCH_PARAM
    };
  }

  if (type === 'imageTriangleMosaic') {
    return {
      ...DEFAULT_CANVAS_DIMENSIONS,
      triangleCount: 432,
      layoutStyle: 'grid',
      layoutRows: 24,
      layoutColumns: 18,
      sizeMin: 1.8,
      sizeMax: 2.2,
      sizeFormat: DEFAULT_SIZE_FORMAT,
      sizeBasis: DEFAULT_SIZE_BASIS,
      spread: 1,
      depthMin: 0,
      depthMax: 0,
      rotationRange: 360,
      tiltRange: 0,
      rotateBasis: 'visibleLoop',
      rotationValue: 0,
      rotations: [0, 60, 120, 180, 240, 300],
      opacityMin: 1,
      opacityMax: 1,
      ambientLight: 1,
      keyLightIntensity: 0.6,
      fillLightIntensity: 0.4,
      driftSpeed: 0,
      palette: normalizePalette(['#ffffff'], []),
      fillBasis: 'pixel',
      strokeBasis: 'defined',
      strokeColor: '#0f172a',
      lineWidth: 0.15,
      lineFormat: DEFAULT_LINE_FORMAT,
      lineBasis: DEFAULT_LINE_BASIS,
      backgroundTop: '#1e1e1e',
      backgroundBottom: '#1e1e1e',
      accentColor: '#ffffff',
      fillColor: '#888888',
      fogNear: 700,
      fogFar: 1400,
      placementMode: 'scatter',
      bandCount: 1,
      ...DEFAULT_TEMPLATE_SKETCH_PARAM
    };
  }

  return {
    ...DEFAULT_CANVAS_DIMENSIONS,
    triangleCount: 88,
    layoutStyle: DEFAULT_LAYOUT_STYLE,
    layoutRows: 8,
    layoutColumns: 11,
    sizeMin: 1.25,
    sizeMax: 6.25,
    sizeFormat: DEFAULT_SIZE_FORMAT,
    sizeBasis: DEFAULT_SIZE_BASIS,
    spread: 1.05,
    depthMin: -260,
    depthMax: 180,
    rotationRange: 360,
    tiltRange: 48,
    rotateBasis: DEFAULT_ROTATE_BASIS,
    rotationValue: 0,
    rotations: [...DEFAULT_ROTATIONS],
    opacityMin: 0.74,
    opacityMax: 0.98,
    ambientLight: 1.1,
    keyLightIntensity: 1.8,
    fillLightIntensity: 1.5,
    driftSpeed: 0.0008,
    palette: normalizePalette(['#f72585', '#b5179e', '#7209b7', '#4cc9f0', '#ffd166', '#fb8500'], []),
    fillBasis: DEFAULT_FILL_BASIS,
    ...DEFAULT_STROKE_LINE_PARAMS,
    backgroundTop: '#31235f',
    backgroundBottom: '#120f1c',
    accentColor: '#ffd166',
    fillColor: '#4cc9f0',
    fogNear: 300,
    fogFar: 1000,
    placementMode: 'scatter',
    bandCount: 5,
    ...DEFAULT_TEMPLATE_SKETCH_PARAM
  };
}

export function buildDefaultScript(type: SketchType): string {
  const defaults = getDefaultSketchParams(type);
  return [
    '// Return an object with optional `type`, `params`, and `triangles`.',
    '// `triangles` lets you fully control placement and color.',
    'return {',
    `  type: '${type}',`,
    '  params: {',
    '    ...defaults,',
    `    triangleCount: ${defaults.triangleCount},`,
    `    placementMode: '${defaults.placementMode}',`,
    '    driftSpeed: 0',
    '  }',
    '};'
  ].join('\n');
}

/** Params, design rows, script, and a single default layer for a sketch type (scene preset reset). */
export function buildSketchTypeState(
  type: SketchType
): Pick<SketchDraft, 'type' | 'script' | 'params' | 'designRows' | 'layers' | 'activeLayerId'> {
  const params = getDefaultSketchParams(type);
  // Stable id so `/new` SSR and client hydrate with the same layer DOM ids (PAT-448).
  const layer = createSketchLayer('Layer 1', type, { id: DEFAULT_NEW_SKETCH_LAYER_ID });

  return {
    type,
    script: buildDefaultScript(type),
    params,
    designRows: seedSketchDesignRows(type, params),
    layers: [layer],
    activeLayerId: layer.id
  };
}

/** New-sketch draft for `/new` and createEmptyDraft(). Keeps sketches/examples/default-new-sketch.json in sync via sync:default-new-sketch. */
export function buildSketchDraft(type?: SketchType, options?: BuildSketchDraftOptions): SketchDraft {
  const sketchType = type ?? 'triangleField';
  const metadata = buildDefaultSketchMetadata({
    sketchCount: options?.sketchCount ?? 1,
    date: options?.date
  });

  return {
    ...metadata,
    ...buildSketchTypeState(sketchType),
    editorMode: 'form',
    export: { ...DEFAULT_EXPORT_SETTINGS }
  };
}
