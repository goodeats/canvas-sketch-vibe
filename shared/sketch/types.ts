import type { fillBases, placementModes, sketchTypes } from './constants.js';

export type PlacementMode = keyof typeof placementModes;
export type FillBasis = keyof typeof fillBases;
export type SketchType = keyof typeof sketchTypes;
export type SketchEditorMode = 'form' | 'script';

export interface SketchParams {
  canvasWidth: number;
  canvasHeight: number;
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
  fillBasis: FillBasis;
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
  /** Side length; preferred over width/height for equilateral geometry. */
  size?: number;
  /** Legacy script fields; when unequal, the average is used as side length. */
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
