export const sketchTypes = {
  triangleField: {
    label: 'Triangle Field',
    description: 'A balanced scatter of flat-shaded triangles across the viewport.'
  },
  layeredTriangleField: {
    label: 'Layered Triangle Field',
    description: 'A denser field with more depth, fog, and subtle motion.'
  }
} as const;

export type SketchType = keyof typeof sketchTypes;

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
}

export interface SketchDocument {
  id: string;
  name: string;
  description: string;
  type: SketchType;
  createdAt: string;
  updatedAt: string;
  params: SketchParams;
}

export interface SketchDraft {
  name: string;
  description: string;
  type: SketchType;
  params: SketchParams;
}

export interface CreateSketchInput {
  name: string;
  description: string;
  type: SketchType;
  params?: Partial<SketchParams>;
}

export interface UpdateSketchInput {
  name: string;
  description: string;
  type: SketchType;
  params: SketchParams;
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
      fogFar: 1400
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
    fogFar: 1000
  };
}

export function buildSketchDraft(type: SketchType = 'layeredTriangleField'): SketchDraft {
  return {
    name: '',
    description: '',
    type,
    params: getDefaultSketchParams(type)
  };
}

export function mergeSketchParams(type: SketchType, incoming?: Partial<SketchParams>): SketchParams {
  const defaults = getDefaultSketchParams(type);
  if (!incoming) {
    return defaults;
  }

  return {
    ...defaults,
    ...incoming,
    palette: Array.isArray(incoming.palette) && incoming.palette.length > 0
      ? incoming.palette.map((value) => String(value))
      : defaults.palette
  };
}

export function normalizeSketchId(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isSketchType(value: string): value is SketchType {
  return value in sketchTypes;
}

export function sortSketchesByUpdatedAt(sketches: SketchDocument[]): SketchDocument[] {
  return [...sketches].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}
