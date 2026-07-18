import * as THREE from 'three';
import { resolvePrimaryPaletteColor, resolveSketchColorForMaterial, sketchTypes } from '@shared/sketch';
import type { SketchDocument, ScriptTriangleSpec } from '@shared/sketch';
import { resolveSketch } from '../model/resolve-sketch';
import {
  createStrokeTriangleGeometry,
  createTriangleGeometryForTemplate,
  resolveTriangleSize
} from './triangle-generation';
import { resolveTriangleSpecs } from './resolve-triangle-specs';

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

  });
}

export function mountSketch(
  container: HTMLElement,
  inputSketch: SketchDocument,
  preResolvedTriangles?: ScriptTriangleSpec[]
): Cleanup {
  const resolved = resolveSketch(inputSketch);
  const { sketch, triangles } = resolved;
  const renderer = createRenderer();

  // Drop orphaned canvases if a prior mount was not disposed (avoids extra WebGL contexts).
  container.replaceChildren();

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
  const triangleSpecs = triangles ?? preResolvedTriangles ?? resolveTriangleSpecs(sketch);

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
      const size = resolveTriangleSize(triangle);
      const position = new THREE.Vector3(triangle.x, triangle.y, triangle.z);
      const rotation = new THREE.Euler(triangle.rotationX, triangle.rotationY, triangle.rotationZ);

      if (triangle.lineWidth && triangle.lineWidth > 0 && triangle.strokeColor) {
        const strokeGeometry = createStrokeTriangleGeometry(
          size,
          triangle.lineWidth,
          sketch.params.templateExampleId
        );
        const strokeColor = resolveSketchColorForMaterial(triangle.strokeColor, triangle.opacity);
        const strokeMaterial = new THREE.MeshBasicMaterial({
          color: strokeColor.color,
          transparent: strokeColor.opacity < 1,
          opacity: strokeColor.opacity,
          side: THREE.DoubleSide
        });
        const strokeMesh = new THREE.Mesh(strokeGeometry, strokeMaterial);
        strokeMesh.position.copy(position);
        strokeMesh.rotation.copy(rotation);
        group.add(strokeMesh);
      }

      const geometry = createTriangleGeometryForTemplate(size, sketch.params.templateExampleId);
      const fillColor = resolveSketchColorForMaterial(
        triangle.color || resolvePrimaryPaletteColor(sketch.params.palette, sketch.params.fillColor),
        triangle.opacity
      );
      const material = new THREE.MeshStandardMaterial({
        color: fillColor.color,
        flatShading: true,
        roughness: sketchTypes[sketch.type].layered ? 0.78 : 0.85,
        metalness: sketchTypes[sketch.type].layered ? 0.08 : 0.05,
        transparent: fillColor.opacity < 1,
        opacity: fillColor.opacity
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.copy(position);
      mesh.rotation.copy(rotation);
      group.add(mesh);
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
