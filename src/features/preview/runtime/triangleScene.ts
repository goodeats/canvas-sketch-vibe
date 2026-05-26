import * as THREE from 'three';
import { sketchTypes } from '@shared/sketch';
import type { ScriptTriangleSpec, SketchDocument } from '@shared/sketch';
import { resolveSketch } from '../model/resolveSketch';
import { buildGeneratedTriangle, createTriangleGeometry, randomRange } from './triangleGeneration';

type Cleanup = () => void;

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

  const initialWidth =
    container.clientWidth > 0 ? container.clientWidth : Math.max(window.innerWidth - 420, 360);
  const initialHeight =
    container.clientHeight > 0 ? container.clientHeight : Math.max(window.innerHeight - 160, 280);
  const triangleSpecs: ScriptTriangleSpec[] = triangles ?? Array.from(
    { length: sketch.params.triangleCount },
    (_value, index) => {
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
        initialWidth,
        initialHeight
      );
    }
  );

  const rebuild = () => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width <= 0 || height <= 0) {
      return;
    }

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
