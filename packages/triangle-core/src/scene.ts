/** Generated output. Shape changes follow the `versioning` skill (sceneVersion). */
export interface SceneItem {
  shape: 'triangle';
  layer: number;
  /** Center (circumcenter) in canvas pixels. */
  x: number;
  y: number;
  /** Side length in pixels, already reduced so the stroke fits. */
  size: number;
  /** Degrees clockwise from pointing up. */
  rotation: number;
  fill: string | null;
  stroke: string | null;
  lineWidth: number;
}

export type SceneBlend = 'normal' | 'multiply' | 'screen';

/** Present when the recipe has more than one layer or any non-default opacity/blend. */
export interface SceneLayer {
  index: number;
  name?: string;
  opacity: number;
  blend: SceneBlend;
}

export interface Scene {
  sceneVersion: number;
  engineVersion: string;
  schemaVersion: number;
  seed: string;
  canvas: { width: number; height: number; background: string };
  layers?: SceneLayer[];
  items: SceneItem[];
}
