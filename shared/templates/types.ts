/** Shape kinds for the template generator. More shapes (hexagon, etc.) will extend this union. */
export type TemplateShapeKind = 'triangle';

export type TemplateDrawCommandType = 'lineTo' | 'rotate' | 'closePath' | 'moveTo' | 'lineToAbs' | 'bezierTo';

export interface TemplateDrawStep {
  id: string;
  type: TemplateDrawCommandType;
  visible: boolean;
  /** lineTo — local x before rotate. moveTo/lineToAbs/bezierTo — absolute x in radius units. */
  x?: number;
  /** moveTo/lineToAbs/bezierTo — absolute y in radius units (canvas y-down). */
  y?: number;
  /** bezierTo — first control point in radius units. */
  cp1x?: number;
  cp1y?: number;
  /** bezierTo — second control point in radius units. */
  cp2x?: number;
  cp2y?: number;
  /**
   * lineTo — multiplier on circumradius for y (drawn as `-radius * yFactor`).
   * Use `inset` to reference the layer inset param.
   */
  yFactor?: number | 'inset';
  /** rotate — angle in radians. */
  angleRad?: number;
}

/** Draw parameters for one template layer path. */
export interface TemplateLayerShape {
  kind: TemplateShapeKind;
  /** pppaaattt `size` — converted to draw radius via `size / sqrt(3)`. */
  size: number;
  /**
   * Edge-midpoint radius ÷ circumradius on each circumcircle step.
   * Flat edges use cos(π/sides) — 0.5 for a triangle, ~0.866 for a hexagon.
   */
  inset: number;
  /** Vertex count for circumcircle walks — 3 equilateral, 4 square, 6 hexagon, etc. */
  sides: number;
  /** Rotation in degrees applied before executing draw steps. */
  rotationDeg: number;
  steps: TemplateDrawStep[];
}

export interface TemplateScalarFieldEntry {
  id: string;
  value: number;
  visible: boolean;
}

export interface TemplateLayerFieldRows {
  size?: TemplateScalarFieldEntry[];
  sides?: TemplateScalarFieldEntry[];
  inset?: TemplateScalarFieldEntry[];
  rotationDeg?: TemplateScalarFieldEntry[];
}

export interface TemplateLayer extends TemplateLayerShape {
  id: string;
  name: string;
  visible: boolean;
  /** Optional variant rows for inspector list panels — scalars stay in sync with the first visible entry. */
  fieldRows?: TemplateLayerFieldRows;
}

export interface TemplateDocument {
  layers: TemplateLayer[];
  activeLayerId: string;
}

/** @deprecated Legacy single-shape JSON — migrated via normalizeTemplateDocument. */
export interface LegacyTemplateDocument extends TemplateLayerShape {}

export type TemplateLayerDrawParams = Pick<TemplateLayer, 'size' | 'inset' | 'rotationDeg' | 'steps'>;

export interface TemplateExample {
  id: string;
  name: string;
  description: string;
  document: TemplateDocument;
}

/** On-disk shape of a user template (`templates/my/<id>.json`). */
export interface TemplateFile extends TemplateExample {
  createdAt: string;
  updatedAt: string;
}

/** `example` templates ship with the app and are read-only; `user` templates are saved files. */
export type TemplateCategory = 'example' | 'user';

export interface TemplateRecord extends TemplateFile {
  category: TemplateCategory;
}

export interface CreateTemplateInput {
  name: string;
  description: string;
  document: TemplateDocument;
}

export type UpdateTemplateInput = CreateTemplateInput;

export interface TemplateNameInput {
  name: string;
}
