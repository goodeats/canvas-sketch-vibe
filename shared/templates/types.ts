/** Shape kinds for the template generator. More shapes (hexagon, etc.) will extend this union. */
export type TemplateShapeKind = 'triangle';

export type TemplateDrawCommandType = 'lineTo' | 'rotate' | 'closePath';

export interface TemplateDrawStep {
  id: string;
  type: TemplateDrawCommandType;
  visible: boolean;
  /** lineTo — canvas x (typically 0). */
  x?: number;
  /**
   * lineTo — multiplier on circumradius for y (drawn as `-radius * yFactor`).
   * Use `inset` to reference the document inset param.
   */
  yFactor?: number | 'inset';
  /** rotate — angle in radians. */
  angleRad?: number;
}

export interface TemplateDocument {
  kind: TemplateShapeKind;
  /** pppaaattt `size` — converted to draw radius via `size / sqrt(3)`. */
  size: number;
  /**
   * Inset along each circumcircle step. 0.5 yields a flat equilateral edge;
   * lower bows inward, higher bows outward.
   */
  inset: number;
  /** Vertex count — 3 for equilateral triangle. */
  sides: number;
  /** Rotation in degrees applied before executing draw steps. */
  rotationDeg: number;
  steps: TemplateDrawStep[];
}

export interface TemplateExample {
  id: string;
  name: string;
  description: string;
  document: TemplateDocument;
}
