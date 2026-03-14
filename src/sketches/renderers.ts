import * as THREE from 'three';
import type { SketchDocument } from '../../shared/sketch';

type Cleanup = () => void;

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

function mountTriangleScene(container: HTMLElement, sketch: SketchDocument, layered: boolean): Cleanup {
  const renderer = createRenderer();
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = layered
    ? new THREE.Fog(sketch.params.backgroundBottom, sketch.params.fogNear, sketch.params.fogFar)
    : null;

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

    for (let index = 0; index < sketch.params.triangleCount; index += 1) {
      const depth = randomRange(sketch.params.depthMin, sketch.params.depthMax);
      const depthScale = layered
        ? THREE.MathUtils.mapLinear(depth, sketch.params.depthMin, sketch.params.depthMax, 0.7, 1.25)
        : 1;
      const baseSize = randomRange(sketch.params.sizeMin, sketch.params.sizeMax) * depthScale;
      const geometry = createTriangleGeometry(
        baseSize * randomRange(0.75, 1.35),
        baseSize * randomRange(0.75, 1.4)
      );
      const material = new THREE.MeshStandardMaterial({
        color: sketch.params.palette[index % sketch.params.palette.length],
        flatShading: true,
        roughness: layered ? 0.78 : 0.85,
        metalness: layered ? 0.08 : 0.05,
        transparent: sketch.params.opacityMin < 1 || sketch.params.opacityMax < 1,
        opacity: randomRange(sketch.params.opacityMin, sketch.params.opacityMax)
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(
        THREE.MathUtils.randFloatSpread(width * sketch.params.spread),
        THREE.MathUtils.randFloatSpread(height * sketch.params.spread),
        depth
      );
      mesh.rotation.set(
        THREE.MathUtils.degToRad(randomRange(-sketch.params.tiltRange, sketch.params.tiltRange)),
        THREE.MathUtils.degToRad(randomRange(-sketch.params.tiltRange, sketch.params.tiltRange)),
        THREE.MathUtils.degToRad(randomRange(0, sketch.params.rotationRange))
      );

      group.add(mesh);
    }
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
  if (sketch.type === 'triangleField') {
    return mountTriangleScene(container, sketch, false);
  }

  return mountTriangleScene(container, sketch, true);
}
