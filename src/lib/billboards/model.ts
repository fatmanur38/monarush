import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { artwork, zones } from '../../market/billboards/catalog.ts';
import { gates, lengthMeters, point } from '../../race/track.ts';

export const sites = zones.map((zone) => ({
  ...zone,
  position: point(lengthMeters * zone.fraction, zone.offset),
}));

export function models(
  repaint: () => void,
  load = (url: string, ready: () => void) =>
    new T.TextureLoader().load(url, ready),
) {
  const scene = new T.Scene();
  const textures = new Map<string, T.Texture>();
  let disposed = false;
  const steel = new T.MeshBasicMaterial({ vertexColors: true });
  const plane = new T.PlaneGeometry(1, 1);
  const panels = sites.map((site) => {
    const { width: w, position: p } = site;
    const h = (w * 9) / 16,
      base = site.id === 1 ? 2.55 : 3.45;
    const group = new T.Group();
    group.position.set(p.x - gates[0].x, p.y - gates[0].y, 0);
    group.rotation.z = -p.heading - 0.47;
    const parts: T.BufferGeometry[] = [];
    function beam(
      x: number,
      y: number,
      z: number,
      a: number,
      b: number,
      c: number,
      color: string,
    ) {
      const shape = new T.BoxGeometry(a, b, c).translate(x, y, z);
      const colors = new Float32Array(24 * 3);
      const tint = new T.Color(color);
      for (let i = 0; i < 24; i++)
        tint
          .clone()
          .multiplyScalar([0.5, 0.7, 0.6, 1, 1, 0.45][i >> 2])
          .toArray(colors, i * 3);
      shape.setAttribute('color', new T.BufferAttribute(colors, 3));
      parts.push(shape);
    }
    for (const sign of [-1, 1]) {
      const x = sign * w * 0.21;
      beam(x, 0, base / 2, 0.38, 0.48, base, '#758199');
      beam(x, 0, 0.35, 0.94, 0.96, 0.7, '#a1a4b3');
      beam(x, 0, base - 0.45, 0.47, 0.54, 0.48, '#393e58');
    }
    beam(0, 0, base + h / 2, w + 0.36, 0.48, h + 0.36, '#252436');
    beam(0, 0, base - 0.24, w + 0.6, 0.73, 0.18, '#545774');
    beam(
      0,
      -0.39,
      base - 0.23,
      w + 0.35,
      0.04,
      0.075,
      site.id === 3 ? '#ffd447' : '#35e7ff',
    );
    beam(0, 0, base + h + 0.22, w + 0.52, 0.7, 0.13, '#afb8cb');
    const frame = new T.Mesh(mergeGeometries(parts), steel);
    parts.forEach((part) => part.dispose());
    const face = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }),
    );
    face.position.set(0, -0.253, base + h / 2);
    face.rotation.x = Math.PI / 2;
    face.scale.set(w, h, 1);
    group.add(frame, face);
    scene.add(group);
    return { site, group, face, frame };
  });
  function update(ids: readonly number[]) {
    if (disposed) return;
    panels.forEach(({ site, face }, i) => {
      const url = artwork(ids[i] ?? site.fallback);
      let texture = textures.get(url);
      if (!texture) {
        texture = load(url, () => {
          if (!disposed) repaint();
        });
        texture.colorSpace = T.SRGBColorSpace;
        texture.anisotropy = 4;
        textures.set(url, texture);
      }
      if (face.material.map !== texture) {
        face.material.map = texture;
        face.material.needsUpdate = true;
        repaint();
      }
    });
  }
  update([]);
  return {
    scene,
    panels,
    update,
    dispose() {
      disposed = true;
      textures.forEach((t) => t.dispose());
      textures.clear();
      panels.forEach(({ face, frame }) => {
        face.material.dispose();
        frame.geometry.dispose();
      });
      plane.dispose();
      steel.dispose();
      scene.clear();
    },
  };
}
