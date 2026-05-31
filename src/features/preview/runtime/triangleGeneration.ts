import * as THREE from 'three';
import type { ScriptTriangleSpec, SketchParams } from '@shared/sketch';
import { resolveGridPosition, resolveTriangleFillColor, resolveTriangleRotationZ } from '@shared/sketch';

/** Circumradius for an equilateral triangle with the given side length (pppaaattt model). */
export function getEquilateralCircumradius(size: number): number {
  return size / Math.sqrt(3);
}

export function resolveTriangleSize(triangle: ScriptTriangleSpec): number {
  if (triangle.size != null && triangle.size > 0) {
    return triangle.size;
  }

  return (triangle.width + triangle.height) / 2;
}

export function createTriangleGeometry(size: number): THREE.BufferGeometry {
  const radius = getEquilateralCircumradius(size);
  const geometry = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    0,
    radius,
    0,
    -radius * (Math.sqrt(3) / 2),
    -radius / 2,
    0,
    radius * (Math.sqrt(3) / 2),
    -radius / 2,
    0
  ]);

  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function randomRange(min: number, max: number): number {
  return THREE.MathUtils.randFloat(min, max);
}

export function buildGeneratedTriangle(
  size: number,
  index: number,
  params: SketchParams
): ScriptTriangleSpec {
  const depth = randomRange(params.depthMin, params.depthMax);
  const bandCount = Math.max(1, params.bandCount);
  const { canvasWidth, canvasHeight } = params;
  let x = 0;
  let y = 0;

  if (params.layoutStyle === 'grid') {
    ({ x, y } = resolveGridPosition(index, params));
  } else if (params.placementMode === 'burst') {
    const radius = Math.pow(Math.random(), 0.5) * Math.min(canvasWidth, canvasHeight) * 0.45 * params.spread;
    const angle = randomRange(0, Math.PI * 2);
    x = Math.cos(angle) * radius;
    y = Math.sin(angle) * radius;
  } else if (params.placementMode === 'bands') {
    const bandIndex = Math.floor(Math.random() * bandCount);
    const bandHeight = canvasHeight / bandCount;
    x = THREE.MathUtils.randFloatSpread(canvasWidth * params.spread);
    y = -canvasHeight / 2 + bandHeight * bandIndex + bandHeight * 0.5 + randomRange(-bandHeight * 0.25, bandHeight * 0.25);
  } else {
    x = THREE.MathUtils.randFloatSpread(canvasWidth * params.spread);
    y = THREE.MathUtils.randFloatSpread(canvasHeight * params.spread);
  }

  return {
    x,
    y,
    z: depth,
    size,
    width: size,
    height: size,
    rotationX: THREE.MathUtils.degToRad(randomRange(-params.tiltRange, params.tiltRange)),
    rotationY: THREE.MathUtils.degToRad(randomRange(-params.tiltRange, params.tiltRange)),
    rotationZ: resolveTriangleRotationZ(index, params),
    color: resolveTriangleFillColor(index, params),
    opacity: randomRange(params.opacityMin, params.opacityMax)
  };
}
