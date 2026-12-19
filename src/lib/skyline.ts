import * as THREE from 'three';
import horizon from './horizon.json';

// A cylinder centred on the eye keeps the skyline at its measured angle,
// independently of the chase distance. Samples contain rise/run * 10,000.
export function skyline() {
  const positions: number[] = [],
    colors: number[] = [],
    index: number[] = [];
  const layers = [0x729dbf, 0x8aa7be, 0x9eb4c8];
  const haze = new THREE.Color(0xc1d1d7);
  function band(top: (i: number) => number, low: number, color: number, bottom: THREE.Color, relief = false) {
    const first = positions.length / 3;
    const n = horizon.length;
    for (let i = 0; i <= n; i++) {
      const azimuth = (i * 2 * Math.PI) / n,
        dx = Math.sin(azimuth),
        dy = Math.cos(azimuth);
      const slope = top(i % n);
      const light = relief
        ? 1 + Math.max(-0.12, Math.min(0.12, (top((i + 1) % n) - top((i + n - 1) % n)) * 33))
        : 1;
      const c = new THREE.Color(color).multiplyScalar(light);
      positions.push(dx, dy, slope, dx, dy, low);
      colors.push(c.r, c.g, c.b, bottom.r, bottom.g, bottom.b);
      const j = first + i * 2;
      if (i) index.push(j - 2, j - 1, j, j, j - 1, j + 1);
    }
  }
  band(() => 0.28, 0, 0x3986ce, new THREE.Color(0xd9edfa));
  for (let j = 2; j >= 0; j--) band((i) => Math.max(0, horizon[i][j] / 10000), -0.035, layers[j], haze, true);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(index);
  const mesh = new THREE.Mesh(
    geom,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  mesh.renderOrder = -20;
  mesh.frustumCulled = false;
  mesh.scale.setScalar(25);
  return mesh;
}
