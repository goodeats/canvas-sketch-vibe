import { createTemplateLayer } from './layers.js';
import { buildPolygonDrawSteps, buildStarDrawSteps, starInnerFactor } from './shapes.js';
import type { TemplateDocument, TemplateDrawStep, TemplateLayerShape } from './types.js';

export type CircumcircleWalkKind = 'polygon' | 'star';

export interface CircumcircleWalkDetection {
  kind: CircumcircleWalkKind;
  sides: number;
}

const INSET_PRECISION = 100;

/** Round inset to the nearest 0.01 — matches pppaaattt-style tuning granularity. */
export function roundTemplateInset(value: number): number {
  return Math.round(value * INSET_PRECISION) / INSET_PRECISION;
}

export function clampTemplateInset(value: number): number {
  return roundTemplateInset(Math.max(0.1, Math.min(1, value)));
}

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

/** How inset compares to flat edges for the current side count. */
export function describeInsetEdge(sides: number, inset: number): 'flat' | 'outward' | 'inward' {
  const delta = roundTemplateInset(inset) - roundTemplateInset(polygonFlatInset(sides));

  if (Math.abs(delta) < 0.005) {
    return 'flat';
  }

  return delta > 0 ? 'outward' : 'inward';
}

/** Resolve the layer inset from explicit value, bow offset, or flat default. */
export function resolveCircumcircleInset(
  config: Pick<CircumcircleWalkConfig, 'sides' | 'inset' | 'bow'>
): number {
  if (config.inset !== undefined) {
    return clampTemplateInset(config.inset);
  }

  const flat = polygonFlatInset(config.sides);

  if (config.bow !== undefined) {
    return clampTemplateInset(flat + config.bow);
  }

  return roundTemplateInset(flat);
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

/** When sides changes, keep the same inset offset relative to flat edges. */
export function retargetCircumcircleSides(shape: TemplateLayerShape, nextSides: number): TemplateLayerShape {
  const sides = Math.max(3, Math.min(24, Math.round(nextSides)));
  const offset = roundTemplateInset(shape.inset - polygonFlatInset(shape.sides));

  return buildCircumcirclePolygonShape({
    sides,
    inset: clampTemplateInset(polygonFlatInset(sides) + offset),
    size: shape.size,
    rotationDeg: shape.rotationDeg
  });
}

function stepsMatchReference(steps: TemplateDrawStep[], expected: TemplateDrawStep[]): boolean {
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
        (step.x === ref.x &&
          (step.yFactor === ref.yFactor ||
            (step.yFactor === 'inset' && ref.yFactor === 'inset') ||
            (typeof step.yFactor === 'number' &&
              typeof ref.yFactor === 'number' &&
              roundTemplateInset(step.yFactor) === roundTemplateInset(ref.yFactor)))))
    );
  });
}

/** True when every step matches the standard polygon circumcircle pattern. */
export function isCircumcirclePolygonSteps(steps: TemplateDrawStep[], sides: number): boolean {
  return stepsMatchReference(steps, buildPolygonDrawSteps(sides));
}

/** True when steps alternate outer/inner radii like a star walk. */
export function isCircumcircleStarSteps(
  steps: TemplateDrawStep[],
  points: number,
  innerFactor: number
): boolean {
  return stepsMatchReference(steps, buildStarDrawSteps(points, innerFactor));
}

/** Detect a collapsible circumcircle walk on the active layer. */
export function detectCircumcircleWalk(shape: TemplateLayerShape): CircumcircleWalkDetection | null {
  if (isCircumcirclePolygonSteps(shape.steps, shape.sides)) {
    return { kind: 'polygon', sides: shape.sides };
  }

  if (isCircumcircleStarSteps(shape.steps, shape.sides, shape.inset)) {
    return { kind: 'star', sides: shape.sides };
  }

  const autoInner = starInnerFactor(shape.sides);
  if (isCircumcircleStarSteps(shape.steps, shape.sides, autoInner)) {
    return { kind: 'star', sides: shape.sides };
  }

  return null;
}

export function formatCircumcircleWalkSummary(detection: CircumcircleWalkDetection, inset: number): string {
  const insetLabel = roundTemplateInset(inset).toFixed(2);

  if (detection.kind === 'star') {
    return `${detection.sides} tips · inner ${insetLabel}`;
  }

  return `${detection.sides} sides · inset ${insetLabel}`;
}

export function rebuildCircumcircleWalkSteps(
  shape: TemplateLayerShape,
  detection: CircumcircleWalkDetection
): TemplateDrawStep[] {
  if (detection.kind === 'star') {
    return buildStarDrawSteps(shape.sides, clampTemplateInset(shape.inset));
  }

  return buildPolygonDrawSteps(shape.sides);
}
