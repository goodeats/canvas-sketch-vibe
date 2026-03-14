export const placementModes = {
  scatter: 'Scatter',
  burst: 'Burst',
  bands: 'Bands'
} as const;

export type PlacementMode = keyof typeof placementModes;

export const sketchTypes = {
  triangleField: {
    label: 'Triangle Field',
    description: 'A balanced scatter of flat-shaded triangles across the viewport.',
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
  }
} as const;

export type SketchType = keyof typeof sketchTypes;
export type SketchEditorMode = 'form' | 'script';

export interface SketchParams {
  triangleCount: number;
  sizeMin: number;
  sizeMax: number;
  spread: number;
  depthMin: number;
  depthMax: number;
  rotationRange: number;
  tiltRange: number;
  opacityMin: number;
  opacityMax: number;
  ambientLight: number;
  keyLightIntensity: number;
  fillLightIntensity: number;
  driftSpeed: number;
  palette: string[];
  backgroundTop: string;
  backgroundBottom: string;
  accentColor: string;
  fillColor: string;
  fogNear: number;
  fogFar: number;
  placementMode: PlacementMode;
  bandCount: number;
}

export interface ScriptTriangleSpec {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  color: string;
  opacity: number;
}

export interface SketchScriptResult {
  type?: SketchType;
  params?: Partial<SketchParams>;
  triangles?: ScriptTriangleSpec[];
}

export interface SketchDocument {
  id: string;
  name: string;
  description: string;
  type: SketchType;
  editorMode: SketchEditorMode;
  script: string;
  createdAt: string;
  updatedAt: string;
  params: SketchParams;
}

export interface SketchDraft {
  name: string;
  description: string;
  type: SketchType;
  editorMode: SketchEditorMode;
  script: string;
  params: SketchParams;
}

export interface CreateSketchInput {
  name: string;
  description: string;
  type: SketchType;
  editorMode?: SketchEditorMode;
  script?: string;
  params?: Partial<SketchParams>;
}

export interface UpdateSketchInput {
  name: string;
  description: string;
  type: SketchType;
  editorMode: SketchEditorMode;
  script: string;
  params: SketchParams;
}

export interface RenameSketchInput {
  name: string;
}

export interface DuplicateSketchInput {
  name: string;
}

export function getDefaultSketchParams(type: SketchType): SketchParams {
  if (type === 'triangleField') {
    return {
      triangleCount: 56,
      sizeMin: 28,
      sizeMax: 92,
      spread: 0.95,
      depthMin: -120,
      depthMax: 120,
      rotationRange: 360,
      tiltRange: 30,
      opacityMin: 0.95,
      opacityMax: 1,
      ambientLight: 1.2,
      keyLightIntensity: 1.8,
      fillLightIntensity: 0.9,
      driftSpeed: 0,
      palette: ['#f25f5c', '#ffe066', '#70c1b3', '#247ba0', '#b5179e'],
      backgroundTop: '#2c1d53',
      backgroundBottom: '#120f1c',
      accentColor: '#ffd6a5',
      fillColor: '#90caf9',
      fogNear: 700,
      fogFar: 1400,
      placementMode: 'scatter',
      bandCount: 5
    };
  }

  if (type === 'burstTriangleField') {
    return {
      triangleCount: 96,
      sizeMin: 28,
      sizeMax: 132,
      spread: 0.9,
      depthMin: -280,
      depthMax: 220,
      rotationRange: 360,
      tiltRange: 52,
      opacityMin: 0.76,
      opacityMax: 1,
      ambientLight: 1.15,
      keyLightIntensity: 2,
      fillLightIntensity: 1.35,
      driftSpeed: 0.0012,
      palette: ['#ff006e', '#ffbe0b', '#3a86ff', '#8338ec', '#fb5607'],
      backgroundTop: '#3d1458',
      backgroundBottom: '#15091c',
      accentColor: '#ffe066',
      fillColor: '#4cc9f0',
      fogNear: 280,
      fogFar: 1040,
      placementMode: 'burst',
      bandCount: 5
    };
  }

  if (type === 'bandsTriangleField') {
    return {
      triangleCount: 78,
      sizeMin: 24,
      sizeMax: 104,
      spread: 1,
      depthMin: -160,
      depthMax: 120,
      rotationRange: 280,
      tiltRange: 24,
      opacityMin: 0.82,
      opacityMax: 1,
      ambientLight: 1.3,
      keyLightIntensity: 1.4,
      fillLightIntensity: 0.7,
      driftSpeed: 0,
      palette: ['#111111', '#f94144', '#f8961e', '#f9c74f', '#90be6d', '#577590'],
      backgroundTop: '#f3efe2',
      backgroundBottom: '#d9d1c2',
      accentColor: '#ffffff',
      fillColor: '#7aa6ff',
      fogNear: 700,
      fogFar: 1500,
      placementMode: 'bands',
      bandCount: 6
    };
  }

  return {
    triangleCount: 88,
    sizeMin: 24,
    sizeMax: 120,
    spread: 1.05,
    depthMin: -260,
    depthMax: 180,
    rotationRange: 360,
    tiltRange: 48,
    opacityMin: 0.74,
    opacityMax: 0.98,
    ambientLight: 1.1,
    keyLightIntensity: 1.8,
    fillLightIntensity: 1.5,
    driftSpeed: 0.0008,
    palette: ['#f72585', '#b5179e', '#7209b7', '#4cc9f0', '#ffd166', '#fb8500'],
    backgroundTop: '#31235f',
    backgroundBottom: '#120f1c',
    accentColor: '#ffd166',
    fillColor: '#4cc9f0',
    fogNear: 300,
    fogFar: 1000,
    placementMode: 'scatter',
    bandCount: 5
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

export function buildSketchDraft(type: SketchType = 'layeredTriangleField'): SketchDraft {
  return {
    name: '',
    description: '',
    type,
    editorMode: 'form',
    script: buildDefaultScript(type),
    params: getDefaultSketchParams(type)
  };
}

export function mergeSketchParams(type: SketchType, incoming?: Partial<SketchParams>): SketchParams {
  const defaults = getDefaultSketchParams(type);
  if (!incoming) {
    return defaults;
  }

  const placementMode = incoming.placementMode;

  return {
    ...defaults,
    ...incoming,
    palette: Array.isArray(incoming.palette) && incoming.palette.length > 0
      ? incoming.palette.map((value) => String(value))
      : defaults.palette,
    placementMode: isPlacementMode(placementMode) ? placementMode : defaults.placementMode
  };
}

export function normalizeSketchId(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isPlacementMode(value: unknown): value is PlacementMode {
  return typeof value === 'string' && value in placementModes;
}

export function isSketchType(value: string): value is SketchType {
  return value in sketchTypes;
}

export function isSketchEditorMode(value: unknown): value is SketchEditorMode {
  return value === 'form' || value === 'script';
}

export function sortSketchesByUpdatedAt(sketches: SketchDocument[]): SketchDocument[] {
  return [...sketches].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}
