import { createTemplateLayer } from './layers.js';
import { buildPolygonDrawSteps } from './shapes.js';
import type { TemplateDocument, TemplateDrawStep, TemplateLayerShape } from './types.js';

/**
 * Config for the pppaaattt circumcircle walk: vertex at full radius, edge midpoint at
 * `inset × radius`, rotate π/sides between each point.
 */
export interface CircumcircleWalkConfig {
  /** Vertex count — 3 for equilateral, 6 for hexagon, etc. */
  sides: number;
  /**
   * Edge-midpoint radius as a fraction of circumradius (the layer `inset` param).
   * When omitted, computed from `bow` or defaults to flat edges.
   */
  inset?: number;
  /**
   * Offset from the flat-edge inset. Positive bows outward, negative bows inward.
   * Ignored when `inset` is set explicitly.
   */
  bow?: number;
  size?: number;
  rotationDeg?: number;
}

/** Rotation step between vertex and edge-midpoint (radians). */
export function circumcircleStepAngleRad(sides: number): number {
  return Math.PI / sides;
}

/**
 * Inset for flat edges: apothem ÷ circumradius = cos(π/sides).
 * Triangle → 0.5, hexagon → √3/2 ≈ 0.866, etc.
 */
export function polygonFlatInset(sides: number): number {
  return Math.cos(Math.PI / sides);
}

/** Bow offset from flat: inset − cos(π/sides). */
export function polygonBowOffset(sides: number, inset: number): number {
  return inset - polygonFlatInset(sides);
}

/** Resolve the layer inset from explicit value, bow offset, or flat default. */
export function resolveCircumcircleInset(config: Pick<CircumcircleWalkConfig, 'sides' | 'inset' | 'bow'>): number {
  if (config.inset !== undefined) {
    return config.inset;
  }

  const flat = polygonFlatInset(config.sides);

  if (config.bow !== undefined) {
    return flat + config.bow;
  }

  return flat;
}

/** Build shape params for a regular polygon circumcircle walk. */
export function buildCircumcirclePolygonShape(config: CircumcircleWalkConfig): TemplateLayerShape {
  const sides = Math.max(3, Math.round(config.sides));
  const inset = resolveCircumcircleInset({ ...config, sides });

  return {
    kind: 'triangle',
    size: config.size ?? 120,
    inset,
    sides,
    rotationDeg: config.rotationDeg ?? 0,
    steps: buildPolygonDrawSteps(sides)
  };
}

/** Build a single-layer document for a regular polygon circumcircle walk. */
export function buildCircumcirclePolygonDocument(
  config: CircumcircleWalkConfig,
  layerName = 'Layer 1'
): TemplateDocument {
  const layer = createTemplateLayer(layerName, buildCircumcirclePolygonShape(config));
  return { layers: [layer], activeLayerId: layer.id };
}

/** When sides changes, keep the same bow relative to flat edges. */
export function retargetCircumcircleSides(
  shape: TemplateLayerShape,
  nextSides: number
): TemplateLayerShape {
  const sides = Math.max(3, Math.min(24, Math.round(nextSides)));
  const bow = polygonBowOffset(shape.sides, shape.inset);

  return buildCircumcirclePolygonShape({
    sides,
    bow,
    size: shape.size,
    rotationDeg: shape.rotationDeg
  });
}

/** True when every step matches the standard polygon circumcircle pattern. */
export function isCircumcirclePolygonSteps(steps: TemplateDrawStep[], sides: number): boolean {
  const expected = buildPolygonDrawSteps(sides);

  if (steps.length !== expected.length) {
    return false;
  }

  return steps.every((step, index) => {
    const ref = expected[index];
    return (
      step.type === ref.type &&
      step.visible === ref.visible &&
      (step.type !== 'rotate' || step.angleRad === ref.angleRad) &&
      (step.type !== 'lineTo' ||
        step.x === ref.x &&
        (step.yFactor === ref.yFactor ||
          (step.yFactor === 'inset' && ref.yFactor === 'inset')))
    );
  });
}
