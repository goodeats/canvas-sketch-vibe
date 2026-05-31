import * as THREE from 'three';
import type { RandomFn, ScriptTriangleSpec, SketchParams } from '@shared/sketch';
import {
  getEquilateralCircumradius,
  getEquilateralTriangleVertices,
  randomInRange,
  resolveGridPosition,
  resolveLineWidthInPixels,
  resolveTriangleFillColor,
  resolveTriangleRotationZ,
  resolveTriangleStrokeColor
} from '@shared/sketch';

export { getEquilateralCircumradius } from '@shared/sketch';

export function resolveTriangleSize(triangle: ScriptTriangleSpec): number {
  if (triangle.size != null && triangle.size > 0) {
    return triangle.size;
  }

  return (triangle.width + triangle.height) / 2;
}

export function createTriangleGeometry(size: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(getEquilateralTriangleVertices(size), 3)
  );
  geometry.computeVertexNormals();
  return geometry;
}

/** Outer triangle mesh used as a visible stroke behind the fill (WebGL ignores line width). */
export function createStrokeTriangleGeometry(size: number, lineWidthPx: number): THREE.BufferGeometry {
  const outerRadius = getEquilateralCircumradius(size) + lineWidthPx;
  const outerSize = outerRadius * Math.sqrt(3);
  return createTriangleGeometry(outerSize);
}

export function randomRange(min: number, max: number, random: RandomFn = Math.random): number {
  return randomInRange(random, min, max);
}

export function buildGeneratedTriangle(
  size: number,
  index: number,
  params: SketchParams,
  random: RandomFn = Math.random
): ScriptTriangleSpec {
  const depth = randomRange(params.depthMin, params.depthMax, random);
  const bandCount = Math.max(1, params.bandCount);
  const { canvasWidth, canvasHeight } = params;
  let x = 0;
  let y = 0;

  if (params.layoutStyle === 'grid') {
    ({ x, y } = resolveGridPosition(index, params));
  } else if (params.placementMode === 'burst') {
    const radius = Math.pow(random(), 0.5) * Math.min(canvasWidth, canvasHeight) * 0.45 * params.spread;
    const angle = randomRange(0, Math.PI * 2, random);
    x = Math.cos(angle) * radius;
    y = Math.sin(angle) * radius;
  } else if (params.placementMode === 'bands') {
    const bandIndex = Math.floor(random() * bandCount);
    const bandHeight = canvasHeight / bandCount;
    x = randomInRange(random, -canvasWidth * params.spread * 0.5, canvasWidth * params.spread * 0.5);
    y = -canvasHeight / 2 + bandHeight * bandIndex + bandHeight * 0.5 + randomRange(-bandHeight * 0.25, bandHeight * 0.25, random);
  } else {
    x = randomInRange(random, -canvasWidth * params.spread * 0.5, canvasWidth * params.spread * 0.5);
    y = randomInRange(random, -canvasHeight * params.spread * 0.5, canvasHeight * params.spread * 0.5);
  }

  const tilt = params.tiltRange > 0
    ? {
        rotationX: THREE.MathUtils.degToRad(randomRange(-params.tiltRange, params.tiltRange, random)),
        rotationY: THREE.MathUtils.degToRad(randomRange(-params.tiltRange, params.tiltRange, random))
      }
    : { rotationX: 0, rotationY: 0 };
  const lineWidth = resolveLineWidthInPixels(params, size);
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
