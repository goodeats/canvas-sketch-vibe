import * as THREE from 'three';

const PALETTE = ['#f72585', '#b5179e', '#7209b7', '#4cc9f0', '#ffd166', '#fb8500'];

function createTriangleGeometry(width, height) {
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

function createRenderer() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

export function createTriangleFieldV2(container) {
  const renderer = createRenderer();
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#120f1c', 300, 1000);

  const camera = new THREE.OrthographicCamera();
  const cluster = new THREE.Group();
  scene.add(cluster);

  scene.add(new THREE.AmbientLight('#ffffff', 1.1));

  const rimLight = new THREE.DirectionalLight('#4cc9f0', 1.5);
  rimLight.position.set(-180, 140, 240);
  scene.add(rimLight);

  const keyLight = new THREE.DirectionalLight('#ffd166', 1.8);
  keyLight.position.set(140, -120, 320);
  scene.add(keyLight);

  let frameId = 0;

  const rebuild = () => {
    const width = container.clientWidth;
    const height = container.clientHeight;

    renderer.setSize(width, height, false);
    camera.left = width / -2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = height / -2;
    camera.near = -1200;
    camera.far = 1200;
    camera.position.set(0, 0, 500);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    cluster.clear();

    const triangleCount = Math.round((width * height) / 16000);

    for (let index = 0; index < triangleCount; index += 1) {
      const depth = THREE.MathUtils.randFloat(-260, 180);
      const size = THREE.MathUtils.randFloat(24, 120) * THREE.MathUtils.mapLinear(depth, -260, 180, 0.7, 1.25);
      const geometry = createTriangleGeometry(
        size * THREE.MathUtils.randFloat(0.75, 1.35),
        size * THREE.MathUtils.randFloat(0.75, 1.4)
      );
      const material = new THREE.MeshStandardMaterial({
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        flatShading: true,
        roughness: 0.78,
        metalness: 0.08,
        transparent: true,
        opacity: THREE.MathUtils.randFloat(0.74, 0.98)
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(
        THREE.MathUtils.randFloatSpread(width * 1.05),
        THREE.MathUtils.randFloatSpread(height * 1.05),
        depth
      );
      mesh.rotation.set(
        THREE.MathUtils.degToRad(THREE.MathUtils.randFloat(-48, 48)),
        THREE.MathUtils.degToRad(THREE.MathUtils.randFloat(-48, 48)),
        THREE.MathUtils.degToRad(THREE.MathUtils.randFloat(0, 360))
      );

      cluster.add(mesh);
    }
  };

  const render = () => {
    frameId = window.requestAnimationFrame(render);
    cluster.rotation.z += 0.0008;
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
    cluster.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
    renderer.dispose();
    renderer.domElement.remove();
  };
}
