import * as THREE from 'three';
import {
  createSeededRandom,
  resolveSizeRangeInPixels,
  resolveTriangleCount,
  resolveTriangleSeed,
  resolveVisibleLayers,
  sketchTypes
} from '@shared/sketch';
import type { ScriptTriangleSpec, SketchDocument } from '@shared/sketch';
import { resolveSketch } from '../model/resolveSketch';
import {
  buildGeneratedTriangle,
  createTriangleGeometry,
  randomRange,
  resolveTriangleSize
} from './triangleGeneration';

type Cleanup = () => void;

/** Fit sketch aspect ratio inside the preview container without stretching. */
function resolveAspectFitSize(
  containerWidth: number,
  containerHeight: number,
  sketchWidth: number,
  sketchHeight: number
): { width: number; height: number } {
  const sketchAspect = sketchWidth / sketchHeight;
  const containerAspect = containerWidth / containerHeight;

  if (containerAspect > sketchAspect) {
    return {
      width: Math.max(1, Math.round(containerHeight * sketchAspect)),
      height: Math.max(1, containerHeight)
    };
  }

  return {
    width: Math.max(1, containerWidth),
    height: Math.max(1, Math.round(containerWidth / sketchAspect))
  };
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

    if (object instanceof THREE.LineSegments) {
      object.geometry.dispose();
      if (Array.isArray(object.material)) {
        object.material.forEach((material: THREE.Material) => material.dispose());
      } else {
        object.material.dispose();
      }
    }
  });
}

export function mountSketch(container: HTMLElement, inputSketch: SketchDocument): Cleanup {
  const resolved = resolveSketch(inputSketch);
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

  const { canvasWidth, canvasHeight } = sketch.params;
  const triangleSpecs: ScriptTriangleSpec[] = triangles ?? (() => {
    const layers = resolveVisibleLayers(sketch);
    let triangleIndex = 0;

    return layers.flatMap((layer) => {
      const layerParams = {
        ...sketch.params,
        ...layer.params,
        canvasWidth,
        canvasHeight,
        backgroundTop: sketch.params.backgroundTop,
        backgroundBottom: sketch.params.backgroundBottom,
        accentColor: sketch.params.accentColor,
        fillColor: sketch.params.fillColor,
        ambientLight: sketch.params.ambientLight,
        keyLightIntensity: sketch.params.keyLightIntensity,
        fillLightIntensity: sketch.params.fillLightIntensity,
        fogNear: sketch.params.fogNear,
        fogFar: sketch.params.fogFar,
        driftSpeed: sketch.params.driftSpeed
      };

      return Array.from({ length: resolveTriangleCount(layerParams) }, () => {
        const random = createSeededRandom(
          resolveTriangleSeed(sketch.id, layer.id, triangleIndex)
        );
        const depth = randomRange(layerParams.depthMin, layerParams.depthMax, random);
        const depthScale = sketchTypes[sketch.type].layered
          ? THREE.MathUtils.mapLinear(depth, layerParams.depthMin, layerParams.depthMax, 0.7, 1.25)
          : 1;
        const { min: sizeMinPx, max: sizeMaxPx } = resolveSizeRangeInPixels(layerParams);
        const baseSize = randomRange(sizeMinPx, sizeMaxPx, random) * depthScale;
        const size = baseSize * randomRange(0.75, 1.35, random);
        const triangle = buildGeneratedTriangle(size, triangleIndex, layerParams, random);
        triangleIndex += 1;
        return triangle;
      });
    });
  })();

  const rebuild = () => {
    const containerWidth = container.clientWidth;
    const containerHeight = container.clientHeight;
    if (containerWidth <= 0 || containerHeight <= 0) {
      return;
    }

    const { width, height } = resolveAspectFitSize(
      containerWidth,
      containerHeight,
      canvasWidth,
      canvasHeight
    );

    renderer.setSize(width, height, false);
    camera.left = canvasWidth / -2;
    camera.right = canvasWidth / 2;
    camera.top = canvasHeight / 2;
    camera.bottom = canvasHeight / -2;
    camera.near = -1600;
    camera.far = 1600;
    camera.position.set(0, 0, 500);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    disposeGroupMeshes(group);
    group.clear();

    triangleSpecs.forEach((triangle) => {
      const geometry = createTriangleGeometry(resolveTriangleSize(triangle));
      const material = new THREE.MeshStandardMaterial({
        color: triangle.color || sketch.params.palette[0],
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

      if (triangle.lineWidth && triangle.lineWidth > 0 && triangle.strokeColor) {
        const edges = new THREE.EdgesGeometry(geometry);
        const strokeMaterial = new THREE.LineBasicMaterial({
          color: triangle.strokeColor,
          transparent: triangle.opacity < 1,
          opacity: triangle.opacity
        });
        const outline = new THREE.LineSegments(edges, strokeMaterial);
        outline.position.copy(mesh.position);
        outline.rotation.copy(mesh.rotation);
        group.add(outline);
      }
    });

    renderer.domElement.style.width = `${width}px`;
    renderer.domElement.style.height = `${height}px`;
    renderer.domElement.style.display = 'block';
  };

  const render = () => {
    frameId = window.requestAnimationFrame(render);
    if (sketch.params.driftSpeed !== 0) {
      group.rotation.z += sketch.params.driftSpeed;
    }
    renderer.render(scene, camera);
  };

  const resizeObserver = new ResizeObserver(() => rebuild());
  resizeObserver.observe(container);

  rebuild();
  render();

  return () => {
    resizeObserver.disconnect();
    window.cancelAnimationFrame(frameId);
    disposeGroupMeshes(group);
    renderer.dispose();
    renderer.domElement.remove();
  };
}
