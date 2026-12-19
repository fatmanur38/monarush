import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type Point = [number, number, number];
export type Surface = (u: number, v: number) => Point;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Sample a curved panel with continuous normals and a local UV grid. */
export function surface(parent: THREE.Group, mat: THREE.Material, cols: number, rows: number, fn: Surface) {
  const pos = [], uv = [], indices = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const u = i / cols, v = j / rows;
    pos.push(...fn(u,v));
    uv.push(u,v);
    if (i && j) {
      const d = j * (cols + 1) + i, a = d - cols - 2;
      indices.push(a, a+1, d, a, d, d-1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const m = new THREE.Mesh(geometry, mat);
  parent.add(m);
  return m;
}

/** Collapse a gridded surface towards its bottom row without moving the frame. */
export function rollingWindow(pane: THREE.Mesh, columns: number) {
  const pos = pane.geometry.getAttribute('position') as THREE.BufferAttribute;
  const bottom = pos.clone();
  for (let i = 0; i < pos.count; i++) bottom.copyAt(i, pos, i % (columns + 1));
  pane.geometry.morphAttributes.position = [bottom];
  pane.updateMorphTargets();
  return (fraction: number) => {
    pane.morphTargetInfluences![0] = fraction;
    pane.visible = fraction < 1;
  };
}

export function solid(parent: THREE.Group, mat: THREE.Material, size: Point, at: Point, bevel = 0) {
  const geometry = bevel ? new RoundedBoxGeometry(...size, 2, bevel) : new THREE.BoxGeometry(...size);
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...at);
  parent.add(mesh);
  return mesh;
}

export function seam(parent: THREE.Group, mat: THREE.Material, points: Point[], r = 0.004, closed = false) {
  const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
  parent.add(new THREE.Mesh(new THREE.TubeGeometry(path, points.length * 3, r, 6, closed), mat));
}

export function border(parent: THREE.Group, mat: THREE.Material, panel: Surface, r: number) {
  const points: Point[] = [];
  for (const side of [0,1,2,3]) for (let i = 0; i < 12; i++) {
    const t = i/12;
    points.push([panel(t,0),panel(1,t),panel(1-t,1),panel(0,1-t)][side]);
  }
  seam(parent,mat,points,r,true);
}

// Merge fixed details per material. Wheels remain separate rotation groups.
export function batch(parent: THREE.Group) {
  const buckets = new Map<THREE.Material, THREE.Mesh[]>();
  for (const m of parent.children) {
    if (!(m instanceof THREE.Mesh) || m.material.transparent || m.name) continue;
    const parts = buckets.get(m.material) ?? [];
    parts.push(m);
    buckets.set(m.material, parts);
  }
  for (const [mat, parts] of buckets) {
    if (parts.length < 2) continue;
    const pieces = parts.map(m => {
      m.updateMatrix();
      const g = m.geometry;
      g.applyMatrix4(m.matrix);
      if (!g.index) g.setIndex(Array.from({length:g.attributes.position.count}, (_,i) => i));
      return g;
    });
    const merged = mergeGeometries(pieces);
    parent.remove(...parts);
    for (const g of pieces) g.dispose();
    parent.add(new THREE.Mesh(merged,mat));
  }
}
