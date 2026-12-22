import type { Material, Mesh, Object3D } from 'three';

/** Is a car this far east/north of the player between them and the chase camera? */
export function hidesPlayer(x: number, y: number, heading: number, already = false) {
  const slack = already ? 0.4 : 0;
  const along = x * Math.sin(heading) + y * Math.cos(heading);
  const side = x * Math.cos(heading) - y * Math.sin(heading);
  return along < -2.4 + slack && along > -14 - slack && Math.abs(side) < 2.6 + slack;
}

/** Draw a car see-through, and put its materials back afterwards. */
export class Ghost {
  on = false;
  private parts = 0;
  private saved = new Map<Material, [boolean, number, boolean]>();

  set(car: Object3D, on: boolean) {
    // Models arrive after their car was added, so look again when parts change.
    if (on === this.on && (!on || car.children.length === this.parts)) return;
    this.on = on;
    this.parts = car.children.length;
    if (!on) {
      for (const [m, [transparent, opacity, depthWrite]] of this.saved)
        Object.assign(m, { transparent, opacity, depthWrite });
      this.saved.clear();
      return;
    }
    car.traverse((node) => {
      const { material } = node as Mesh;
      if (!material) return;
      for (const m of [material].flat()) {
        if (this.saved.has(m)) continue;
        this.saved.set(m, [m.transparent, m.opacity, m.depthWrite]);
        Object.assign(m, { transparent: true, opacity: m.opacity * 0.22, depthWrite: false });
      }
    });
  }
}
