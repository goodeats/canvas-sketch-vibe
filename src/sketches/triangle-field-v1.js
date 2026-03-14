import * as THREE from 'three';

const PALETTE = ['#f25f5c', '#ffe066', '#70c1b3', '#247ba0', '#b5179e'];

function createTriangleGeometry(size) {
  const height = size * Math.sqrt(3) * 0.5;
  const geometry = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    0,
    height * 0.7,
    0,
    -size * 0.6,
    -height * 0.5,
    0,
    size * 0.6,
    -height * 0.5,
    0
  ]);

  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function createRenderer() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

export function createTriangleFieldV1(container) {
  const renderer = createRenderer();
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  const group = new THREE.Group();
  scene.add(group);

  scene.add(new THREE.AmbientLight('#ffffff', 1.2));

  const keyLight = new THREE.DirectionalLight('#ffd6a5', 1.8);
  keyLight.position.set(0, 0, 300);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#90caf9', 0.9);
  fillLight.position.set(-120, 80, 180);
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
    camera.near = -1000;
    camera.far = 1000;
    camera.position.set(0, 0, 400);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    group.clear();

    const triangleCount = Math.round((width * height) / 22000);

    for (let index = 0; index < triangleCount; index += 1) {
      const size = THREE.MathUtils.randFloat(28, 92);
      const geometry = createTriangleGeometry(size);
      const material = new THREE.MeshStandardMaterial({
        color: PALETTE[index % PALETTE.length],
        flatShading: true,
        roughness: 0.85,
        metalness: 0.05
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(
        THREE.MathUtils.randFloatSpread(width * 0.95),
        THREE.MathUtils.randFloatSpread(height * 0.95),
        THREE.MathUtils.randFloat(-120, 120)
      );
      mesh.rotation.set(
        THREE.MathUtils.degToRad(THREE.MathUtils.randFloat(-30, 30)),
        THREE.MathUtils.degToRad(THREE.MathUtils.randFloat(-30, 30)),
        THREE.MathUtils.degToRad(THREE.MathUtils.randFloat(0, 360))
      );

      group.add(mesh);
    }
  };

  const render = () => {
    frameId = window.requestAnimationFrame(render);
    renderer.render(scene, camera);
  };

  const handleResize = () => {
    rebuild();
  };

  rebuild();
  render();
  window.addEventListener('resize', handleResize);

  return () => {
    window.cancelAnimationFrame(frameId);
    window.removeEventListener('resize', handleResize);
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
    renderer.dispose();
    renderer.domElement.remove();
  };
}
