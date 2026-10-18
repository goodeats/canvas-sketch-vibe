import {
  addPoint,
  lerpPoint,
  offsetFromEdge,
  outwardNormal,
  type PathPoint,
  scalePoint
} from './path-point.js';
import type { TemplateDrawStep } from './types.js';

export interface PretzelLobeTuning {
  edgeAlong: number;
  edgeOutward: number;
  outerAlong: number;
  outerPush: number;
  rightEndAlong: number;
}

const DEFAULT_LOBE: PretzelLobeTuning = {
  edgeAlong: 0.2,
  edgeOutward: 0.35,
  outerAlong: 0.45,
  outerPush: 0.72,
  rightEndAlong: 0.18
};

/** Flat-base equilateral triangle scaffold in circumradius units. */
export interface PretzelTriangleScaffold {
  top: PathPoint;
  bottomLeft: PathPoint;
  bottomRight: PathPoint;
  bottomLeftLeg: PathPoint;
  bottomRightLeg: PathPoint;
  baseMid: PathPoint;
}

export function createPretzelTriangleScaffold(tailLength = 0.22): PretzelTriangleScaffold {
  const sqrt3 = Math.sqrt(3);
  const bottomLeft = { x: -sqrt3 / 2, y: 0.5 };
  const bottomRight = { x: sqrt3 / 2, y: 0.5 };

  return {
    top: { x: 0, y: -1 },
    bottomLeft,
    bottomRight,
    bottomLeftLeg: addPoint(bottomLeft, { x: -tailLength * 0.45, y: tailLength }),
    bottomRightLeg: addPoint(bottomRight, { x: tailLength * 0.45, y: tailLength }),
    baseMid: { x: 0, y: bottomLeft.y }
  };
}

function pushMoveTo(steps: TemplateDrawStep[], id: string, point: PathPoint): void {
  steps.push({ id, type: 'moveTo', visible: true, x: point.x, y: point.y });
}

function pushLineToAbs(steps: TemplateDrawStep[], id: string, point: PathPoint): void {
  steps.push({ id, type: 'lineToAbs', visible: true, x: point.x, y: point.y });
}

function leftLobeToTopSteps(
  idPrefix: string,
  bottomLeft: PathPoint,
  top: PathPoint,
  tuning: PretzelLobeTuning
): TemplateDrawStep[] {
  const outer = addPoint(
    lerpPoint(bottomLeft, top, tuning.outerAlong),
    scalePoint(outwardNormal(bottomLeft, top), tuning.outerPush)
  );

  return [
    {
      id: `${idPrefix}-bezier-left`,
      type: 'bezierTo',
      visible: true,
      cp1x: offsetFromEdge(bottomLeft, top, tuning.edgeAlong, tuning.edgeOutward).x,
      cp1y: offsetFromEdge(bottomLeft, top, tuning.edgeAlong, tuning.edgeOutward).y,
      cp2x: outer.x,
      cp2y: outer.y,
      x: top.x,
      y: top.y
    }
  ];
}

function leftLobeToCrossSteps(
  idPrefix: string,
  bottomLeft: PathPoint,
  top: PathPoint,
  leftCross: PathPoint,
  tuning: PretzelLobeTuning
): TemplateDrawStep[] {
  const outer = addPoint(
    lerpPoint(bottomLeft, top, tuning.outerAlong),
    scalePoint(outwardNormal(bottomLeft, top), tuning.outerPush)
  );

  return [
    {
      id: `${idPrefix}-bezier-left`,
      type: 'bezierTo',
      visible: true,
      cp1x: offsetFromEdge(bottomLeft, top, tuning.edgeAlong, tuning.edgeOutward).x,
      cp1y: offsetFromEdge(bottomLeft, top, tuning.edgeAlong, tuning.edgeOutward).y,
      cp2x: outer.x,
      cp2y: outer.y,
      x: leftCross.x,
      y: leftCross.y
    }
  ];
}

function crossToTopSteps(idPrefix: string, leftCross: PathPoint, top: PathPoint): TemplateDrawStep[] {
  return [
    {
      id: `${idPrefix}-bezier-cross-top`,
      type: 'bezierTo',
      visible: true,
      cp1x: addPoint(leftCross, { x: -0.08, y: -0.1 }).x,
      cp1y: addPoint(leftCross, { x: -0.08, y: -0.1 }).y,
      cp2x: addPoint(top, { x: 0.1, y: 0.05 }).x,
      cp2y: addPoint(top, { x: 0.1, y: 0.05 }).y,
      x: top.x,
      y: top.y
    }
  ];
}

function topToRightCrossSteps(
  idPrefix: string,
  top: PathPoint,
  bottomRight: PathPoint,
  rightCross: PathPoint,
  tuning: PretzelLobeTuning
): TemplateDrawStep[] {
  const outer = addPoint(
    lerpPoint(bottomRight, top, tuning.outerAlong),
    scalePoint(outwardNormal(bottomRight, top), tuning.outerPush)
  );

  return [
    {
      id: `${idPrefix}-bezier-right`,
      type: 'bezierTo',
      visible: true,
      cp1x: offsetFromEdge(top, bottomRight, tuning.edgeAlong, tuning.edgeOutward).x,
      cp1y: offsetFromEdge(top, bottomRight, tuning.edgeAlong, tuning.edgeOutward).y,
      cp2x: outer.x,
      cp2y: outer.y,
      x: rightCross.x,
      y: rightCross.y
    }
  ];
}

function rightCrossToCornerSteps(
  idPrefix: string,
  rightCross: PathPoint,
  bottomRight: PathPoint,
  top: PathPoint,
  tuning: PretzelLobeTuning
): TemplateDrawStep[] {
  const end = lerpPoint(bottomRight, top, tuning.rightEndAlong);

  return [
    {
      id: `${idPrefix}-bezier-right-down`,
      type: 'bezierTo',
      visible: true,
      cp1x: addPoint(rightCross, { x: 0.08, y: -0.08 }).x,
      cp1y: addPoint(rightCross, { x: 0.08, y: -0.08 }).y,
      cp2x: offsetFromEdge(bottomRight, top, tuning.edgeAlong, tuning.edgeOutward * 0.7).x,
      cp2y: offsetFromEdge(bottomRight, top, tuning.edgeAlong, tuning.edgeOutward * 0.7).y,
      x: end.x,
      y: end.y
    }
  ];
}

function pushBaseAndLegs(
  steps: TemplateDrawStep[],
  scaffold: PretzelTriangleScaffold,
  idPrefix: string
): void {
  pushLineToAbs(steps, `${idPrefix}-line-br`, scaffold.bottomRight);
  pushLineToAbs(steps, `${idPrefix}-line-br-leg`, scaffold.bottomRightLeg);
  pushLineToAbs(steps, `${idPrefix}-line-base`, scaffold.baseMid);
  pushLineToAbs(steps, `${idPrefix}-line-bl-leg`, scaffold.bottomLeftLeg);
  steps.push({ id: `${idPrefix}-close`, type: 'closePath', visible: true });
}

/** One draw command added per attempt (1–12). */
export function buildPretzelProgressiveDrawSteps(attempt: number): TemplateDrawStep[] {
  const clamped = Math.max(1, Math.min(12, Math.round(attempt)));
  const scaffold = createPretzelTriangleScaffold();
  const { top, bottomLeft, bottomRight } = scaffold;
  const steps: TemplateDrawStep[] = [];

  pushMoveTo(steps, 'pz-move-bl-leg', scaffold.bottomLeftLeg);
  if (clamped === 1) {
    return steps;
  }

  pushLineToAbs(steps, 'pz-line-bl', bottomLeft);
  if (clamped === 2) {
    return steps;
  }

  if (clamped <= 6) {
    pushLineToAbs(steps, 'pz-line-left', top);
    if (clamped === 3) {
      return steps;
    }

    pushLineToAbs(steps, 'pz-line-right', bottomRight);
    if (clamped === 4) {
      return steps;
    }

    pushLineToAbs(steps, 'pz-line-br-leg', scaffold.bottomRightLeg);
    if (clamped === 5) {
      return steps;
    }

    pushLineToAbs(steps, 'pz-line-base', scaffold.baseMid);
    steps.push({ id: 'pz-close', type: 'closePath', visible: true });
    return steps;
  }

  steps.length = 0;
  pushMoveTo(steps, 'pz-move-bl-leg', scaffold.bottomLeftLeg);
  pushLineToAbs(steps, 'pz-line-bl', bottomLeft);

  const tuningByAttempt: Record<number, PretzelLobeTuning> = {
    7: { ...DEFAULT_LOBE, outerPush: 0.5 },
    8: { ...DEFAULT_LOBE, outerPush: 0.62 },
    9: { ...DEFAULT_LOBE, outerPush: 0.72, rightEndAlong: 0.18 },
    10: { ...DEFAULT_LOBE, outerPush: 0.78, edgeOutward: 0.4 },
    11: { ...DEFAULT_LOBE, outerPush: 0.85, edgeOutward: 0.42, outerAlong: 0.42 },
    12: { ...DEFAULT_LOBE, outerPush: 0.88, edgeOutward: 0.44, outerAlong: 0.4, rightEndAlong: 0.15 }
  };

  const tuning = tuningByAttempt[clamped] ?? DEFAULT_LOBE;
  const leftCross = lerpPoint(bottomLeft, top, 0.72);
  const rightCross = lerpPoint(bottomRight, top, 0.72);

  if (clamped <= 10) {
    if (clamped === 7 || clamped === 8) {
      steps.push(...leftLobeToTopSteps('pz', bottomLeft, top, tuning));
      pushLineToAbs(steps, 'pz-line-right', bottomRight);
      pushBaseAndLegs(steps, scaffold, 'pz');
      return steps;
    }

    steps.push(...leftLobeToCrossSteps('pz', bottomLeft, top, leftCross, tuning));
    if (clamped === 9) {
      steps.push(...crossToTopSteps('pz', leftCross, top));
      pushLineToAbs(steps, 'pz-line-right', bottomRight);
      pushBaseAndLegs(steps, scaffold, 'pz');
      return steps;
    }

    steps.push(...crossToTopSteps('pz', leftCross, top));
    steps.push(...topToRightCrossSteps('pz', top, bottomRight, rightCross, tuning));
    if (clamped === 10) {
      pushLineToAbs(steps, 'pz-line-br', bottomRight);
      pushBaseAndLegs(steps, scaffold, 'pz');
      return steps;
    }
  }

  steps.push(...leftLobeToCrossSteps('pz', bottomLeft, top, leftCross, tuning));
  steps.push(...crossToTopSteps('pz', leftCross, top));
  steps.push(...topToRightCrossSteps('pz', top, bottomRight, rightCross, tuning));
  steps.push(...rightCrossToCornerSteps('pz', rightCross, bottomRight, top, tuning));
  pushBaseAndLegs(steps, scaffold, 'pz');
  return steps;
}

export function buildPretzelStage0DrawSteps(): TemplateDrawStep[] {
  return buildPretzelProgressiveDrawSteps(6);
}

export function buildPretzelStage1DrawSteps(): TemplateDrawStep[] {
  return buildPretzelProgressiveDrawSteps(8);
}

export function buildPretzelTriangleDrawSteps(): TemplateDrawStep[] {
  return buildPretzelProgressiveDrawSteps(12);
}
