import type { FramePixels, RandomFn, ScriptTriangleSpec, SketchParams } from '@shared/sketch';
import {
  getEquilateralCircumradius,
  getEquilateralTriangleVertices,
  randomInRange,
  resolveBandsPosition,
  resolveBurstPosition,
  resolveFullSketchFrame,
  resolveGridPosition,
  resolveLineWidthInPixels,
  resolveScatterPosition,
  resolveTriangleFillColor,
  resolveTriangleRotationZ,
  resolveTriangleStrokeColor
} from '@shared/sketch';
import { resolveTemplateDocumentForSketch } from '@shared/sketch/template-selection';
import * as THREE from 'three';
import { createTemplateGeometry } from './template-geometry';

export { getEquilateralCircumradius } from '@shared/sketch';

type SketchTemplateParams = Pick<SketchParams, 'templateExampleId' | 'templateDocument'>;

export function resolveTriangleSize(triangle: ScriptTriangleSpec): number {
  if (triangle.size != null && triangle.size > 0) {
    return triangle.size;
  }

  return (triangle.width + triangle.height) / 2;
}

export function createTriangleGeometry(size: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(getEquilateralTriangleVertices(size), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createTriangleGeometryForTemplate(
  size: number,
  template: SketchTemplateParams
): THREE.BufferGeometry {
  const document = resolveTemplateDocumentForSketch(
    template.templateExampleId,
    size,
    template.templateDocument
  );
  return createTemplateGeometry(document);
}

/** Outer triangle mesh used as a visible stroke behind the fill (WebGL ignores line width). */
export function createStrokeTriangleGeometry(
  size: number,
  lineWidthPx: number,
  template: SketchTemplateParams
): THREE.BufferGeometry {
  const outerRadius = getEquilateralCircumradius(size) + lineWidthPx;
  const outerSize = outerRadius * Math.sqrt(3);
  return createTriangleGeometryForTemplate(outerSize, template);
}

export function randomRange(min: number, max: number, random: RandomFn = Math.random): number {
  return randomInRange(random, min, max);
}

export function buildGeneratedTriangle(
  size: number,
  index: number,
  params: SketchParams,
  random: RandomFn = Math.random,
  placementFrame?: FramePixels
): ScriptTriangleSpec {
  const depth = randomRange(params.depthMin, params.depthMax, random);
  const frame = placementFrame ?? resolveFullSketchFrame(params.canvasWidth, params.canvasHeight);
  let x = 0;
  let y = 0;

  if (params.layoutStyle === 'grid') {
    ({ x, y } = resolveGridPosition(index, params, frame));
  } else if (params.placementMode === 'burst') {
    ({ x, y } = resolveBurstPosition(params, frame, random));
  } else if (params.placementMode === 'bands') {
    ({ x, y } = resolveBandsPosition(params, frame, random));
  } else {
    ({ x, y } = resolveScatterPosition(params, frame, random));
  }

  const tilt =
    params.tiltRange > 0
      ? {
          rotationX: THREE.MathUtils.degToRad(randomRange(-params.tiltRange, params.tiltRange, random)),
          rotationY: THREE.MathUtils.degToRad(randomRange(-params.tiltRange, params.tiltRange, random))
        }
      : { rotationX: 0, rotationY: 0 };
  const lineWidth = resolveLineWidthInPixels(params, size, frame);
  const strokeColor = lineWidth > 0 ? resolveTriangleStrokeColor(index, params, random) : undefined;

  return {
    x,
    y,
    z: depth,
    size,
    width: size,
    height: size,
    ...tilt,
    rotationZ: resolveTriangleRotationZ(index, params, random),
    color: resolveTriangleFillColor(index, params, random),
    opacity: randomRange(params.opacityMin, params.opacityMax, random),
    strokeColor,
    lineWidth
  };
}
