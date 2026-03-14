import * as THREE from 'three';
import {
  getDefaultSketchParams,
  mergeSketchParams,
  sketchTypes
} from '../../shared/sketch';
import type {
  ScriptTriangleSpec,
  SketchDocument,
  SketchParams,
  SketchScriptResult,
  SketchType
} from '../../shared/sketch';

type Cleanup = () => void;

interface ResolvedSketch {
  sketch: SketchDocument;
  triangles?: ScriptTriangleSpec[];
}

interface ScriptHelpers {
  random: (min: number, max: number) => number;
  pick: <Value>(values: Value[]) => Value;
  radians: (degrees: number) => number;
  range: <Value>(count: number, mapper: (index: number) => Value) => Value[];
}

function createTriangleGeometry(width: number, height: number): THREE.BufferGeometry {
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

function createRenderer(): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

function disposeGroupMeshes(group: THREE.Group): void {
  group.traverse((object: THREE.Object3D) => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      if (Array.isArray(object.material)) {
        object.material.forEach((material: THREE.Material) => material.dispose());
      } else {
        object.material.dispose();
      }
    }
  });
}

function randomRange(min: number, max: number): number {
  return THREE.MathUtils.randFloat(min, max);
}

function createScriptHelpers(): ScriptHelpers {
  return {
    random: (min, max) => randomRange(min, max),
    pick: <Value,>(values: Value[]) => values[Math.floor(Math.random() * values.length)],
    radians: (degrees) => THREE.MathUtils.degToRad(degrees),
    range: <Value,>(count: number, mapper: (index: number) => Value) =>
      Array.from({ length: count }, (_entry, index) => mapper(index))
  };
}

function evaluateScript(sketch: SketchDocument): SketchScriptResult {
  const script = sketch.script.trim();
  if (!script) {
    return {};
  }

  const evaluator = new Function(
    'defaults',
    'helpers',
    `"use strict";\n${script}`
  ) as (defaults: SketchParams, helpers: ScriptHelpers) => SketchScriptResult;

  const result = evaluator(getDefaultSketchParams(sketch.type), createScriptHelpers());
  return typeof result === 'object' && result ? result : {};
}

export function resolveSketch(sketch: SketchDocument): ResolvedSketch {
  if (sketch.editorMode !== 'script') {
    return { sketch };
  }

  const result = evaluateScript(sketch);
  const nextType: SketchType = result.type ?? sketch.type;
  const mergedParams = mergeSketchParams(nextType, {
    ...sketch.params,
    ...result.params
  });

  return {
    sketch: {
      ...sketch,
      type: nextType,
      params: mergedParams
    },
    triangles: Array.isArray(result.triangles) ? result.triangles : undefined
  };
}

function buildGeneratedTriangle(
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

function mountTriangleScene(container: HTMLElement, resolved: ResolvedSketch): Cleanup {
  const { sketch, triangles } = resolved;
  const renderer = createRenderer();
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  if (sketchTypes[sketch.type].layered) {
    scene.fog = new THREE.Fog(sketch.params.backgroundBottom, sketch.params.fogNear, sketch.params.fogFar);
  }

  const camera = new THREE.OrthographicCamera();
  const group = new THREE.Group();
  scene.add(group);

  scene.add(new THREE.AmbientLight('#ffffff', sketch.params.ambientLight));

  const keyLight = new THREE.DirectionalLight(sketch.params.accentColor, sketch.params.keyLightIntensity);
  keyLight.position.set(140, -120, 320);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(sketch.params.fillColor, sketch.params.fillLightIntensity);
  fillLight.position.set(-180, 140, 240);
  scene.add(fillLight);

  let frameId = 0;

  const rebuild = () => {
    const width = container.clientWidth;
    const height = container.clientHeight;

    renderer.setSize(width, height, false);
    camera.left = width / -2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = height / -2;
    camera.near = -1600;
    camera.far = 1600;
    camera.position.set(0, 0, 500);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    disposeGroupMeshes(group);
    group.clear();

    const triangleSpecs = triangles ?? Array.from({ length: sketch.params.triangleCount }, (_value, index) => {
      const depth = randomRange(sketch.params.depthMin, sketch.params.depthMax);
      const depthScale = sketchTypes[sketch.type].layered
        ? THREE.MathUtils.mapLinear(depth, sketch.params.depthMin, sketch.params.depthMax, 0.7, 1.25)
        : 1;
      const baseSize = randomRange(sketch.params.sizeMin, sketch.params.sizeMax) * depthScale;
      return buildGeneratedTriangle(
        baseSize * randomRange(0.75, 1.35),
        baseSize * randomRange(0.75, 1.4),
        index,
        sketch.params,
        width,
        height
      );
    });

    triangleSpecs.forEach((triangle, index) => {
      const geometry = createTriangleGeometry(triangle.width, triangle.height);
      const material = new THREE.MeshStandardMaterial({
        color: triangle.color || sketch.params.palette[index % sketch.params.palette.length],
        flatShading: true,
        roughness: sketchTypes[sketch.type].layered ? 0.78 : 0.85,
        metalness: sketchTypes[sketch.type].layered ? 0.08 : 0.05,
        transparent: triangle.opacity < 1,
        opacity: triangle.opacity
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(triangle.x, triangle.y, triangle.z);
      mesh.rotation.set(triangle.rotationX, triangle.rotationY, triangle.rotationZ);
      group.add(mesh);
    });
  };

  const render = () => {
    frameId = window.requestAnimationFrame(render);
    if (sketch.params.driftSpeed !== 0) {
      group.rotation.z += sketch.params.driftSpeed;
    }
    renderer.render(scene, camera);
  };

  const handleResize = () => rebuild();

  rebuild();
  render();
  window.addEventListener('resize', handleResize);

  return () => {
    window.cancelAnimationFrame(frameId);
    window.removeEventListener('resize', handleResize);
    disposeGroupMeshes(group);
    renderer.dispose();
    renderer.domElement.remove();
  };
}

export function mountSketch(container: HTMLElement, sketch: SketchDocument): Cleanup {
  return mountTriangleScene(container, resolveSketch(sketch));
}
