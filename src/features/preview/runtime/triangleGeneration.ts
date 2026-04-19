import * as THREE from 'three';
import type { ScriptTriangleSpec, SketchParams } from '@shared/sketch';

export function createTriangleGeometry(width: number, height: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    0,
    height * 0.58,
    0,
    -width * 0.52,
    -height * 0.42,
    0,
    width * 0.52,
    -height * 0.42,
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
  width: number,
  height: number,
  index: number,
  params: SketchParams,
  viewportWidth: number,
  viewportHeight: number
): ScriptTriangleSpec {
  const depth = randomRange(params.depthMin, params.depthMax);
  const bandCount = Math.max(1, params.bandCount);
  let x = 0;
  let y = 0;

  if (params.placementMode === 'burst') {
    const radius = Math.pow(Math.random(), 0.5) * Math.min(viewportWidth, viewportHeight) * 0.45 * params.spread;
    const angle = randomRange(0, Math.PI * 2);
    x = Math.cos(angle) * radius;
    y = Math.sin(angle) * radius;
  } else if (params.placementMode === 'bands') {
    const bandIndex = Math.floor(Math.random() * bandCount);
    const bandHeight = viewportHeight / bandCount;
    x = THREE.MathUtils.randFloatSpread(viewportWidth * params.spread);
    y = -viewportHeight / 2 + bandHeight * bandIndex + bandHeight * 0.5 + randomRange(-bandHeight * 0.25, bandHeight * 0.25);
  } else {
    x = THREE.MathUtils.randFloatSpread(viewportWidth * params.spread);
    y = THREE.MathUtils.randFloatSpread(viewportHeight * params.spread);
  }

  return {
    x,
    y,
    z: depth,
    width,
    height,
    rotationX: THREE.MathUtils.degToRad(randomRange(-params.tiltRange, params.tiltRange)),
    rotationY: THREE.MathUtils.degToRad(randomRange(-params.tiltRange, params.tiltRange)),
    rotationZ: THREE.MathUtils.degToRad(randomRange(0, params.rotationRange)),
    color: params.palette[index % params.palette.length],
    opacity: randomRange(params.opacityMin, params.opacityMax)
  };
}
