import * as T from 'three';
import { texture, plateMap } from './carFinish';
import {
  border,
  mix,
  seam,
  solid,
  surface,
  type Surface,
  type Point,
} from './carMesh';

const tau = Math.PI * 2;
function lamp(front: boolean, fog: boolean) {
  const map = texture(512, 256, (c) => {
    const base = c.createLinearGradient(0, 0, 0, 256);
    const tones = front
      ? ['#434650', '#f9fcff', '#898c94', '#fafafa', '#777b81']
      : ['#4f0012', '#bf071b', '#8f0011', '#51000a'];
    tones.forEach((s, i) => base.addColorStop(i / (tones.length - 1), s));
    c.fillStyle = base;
    c.fillRect(0, 0, 512, 256);
    for (const [x, y, r] of [
      [161, 134, 101],
      [378, 107, 86],
    ]) {
      const bulb = c.createRadialGradient(x, y, 1, x, y, r);
      const colors = front
        ? ['#faffff', '#d4d6db', '#474b53', '#ffffff', '#cdd4db', '#50535a']
        : ['#e10013', '#870009', '#ff2332', '#57000a', '#b8001b', '#450007'];
      colors.forEach((color, i) => bulb.addColorStop(i / 5, color));
      c.fillStyle = bulb;
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      c.fill();
      for (let i = 0; i < 34; i++) {
        const a = (tau * i) / 34;
        c.strokeStyle = i % 2 ? '#ffffff69' : '#08091c66';
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(x + r * 0.43 * Math.cos(a), y + r * 0.43 * Math.sin(a));
        c.lineTo(x + r * 0.93 * Math.cos(a), y + r * 0.93 * Math.sin(a));
        c.stroke();
      }
    }
    if (!front) {
      c.fillStyle = '#69000ec0';
      c.fillRect(0, 0, 512, 256);
      c.fillStyle = '#29262c';
      c.fillRect(0, 204, 512, 52);
      c.fillStyle = '#aaa594';
      c.fillRect(0, 212, 512, 26);
      for (let i = 0; i < 512; i += 6) {
        c.fillStyle = '#28202570';
        c.fillRect(i, 212, 2, 26);
      }
    }
    if (fog) {
      const haze = c.createRadialGradient(211, 156, 18, 215, 125, 315);
      haze.addColorStop(0, '#dcdac4ed');
      haze.addColorStop(0.67, '#b4b297d9');
      haze.addColorStop(1, '#747462a6');
      c.fillStyle = haze;
      c.fillRect(0, 0, 512, 256);
      let seed = 333;
      const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 3000; i++) {
        const x = rand() * 512,
          y = rand() * 256,
          r = 0.4 + rand() ** 5 * 4;
        c.fillStyle = '#49483e25';
        c.beginPath();
        c.arc(x, y, r, 0, tau);
        c.fill();
        c.fillStyle = '#fffffa6b';
        c.fillRect(x - r * 0.55, y - r * 0.68, r * 0.86, r * 0.45);
      }
    }
  });
  return new T.MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: front ? 0.13 : 0.35,
    roughness: fog ? 0.82 : 0.21,
    side: T.DoubleSide,
  });
}

export function flags() {
  return texture(256, 160, (c) => {
    c.fillStyle = '#b40717';
    c.fillRect(0, 0, 256, 160);
    for (const [x, r, color] of [
      [95, 59, 'white'],
      [111, 48, '#b40717'],
    ] as const) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, 80, r, 0, tau);
      c.fill();
    }
    c.fillStyle = 'white';
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI + (i * tau) / 10,
        r = i % 2 ? 12 : 31;
      c.lineTo(168 + r * Math.cos(a), 80 + r * Math.sin(a));
    }
    c.fill();
  });
}
export function fiat() {
  return texture(256, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 180, 245);
    g.addColorStop(0, '#fb5e64');
    g.addColorStop(0.43, '#9e0e23');
    g.addColorStop(1, '#340514');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 6) {
      c.fillStyle = '#23000b42';
      c.fillRect(i, 0, 2, 256);
    }
    c.font = 'bold 146px Arial';
    c.textAlign = 'center';
    c.fillStyle = '#e9e7da';
    c.fillText('FIAT', 128, 181, 190);
  });
}

export function lineaTrim(car: T.Group, black: T.Material, chrome: T.Material) {
  const badge = new T.MeshBasicMaterial({ map: fiat() });
  const plate = new T.MeshBasicMaterial({
    map: plateMap('59 APT 333', 'ADRES OTOMOTİV'),
  });
  const flag = new T.MeshBasicMaterial({ map: flags() });
  const brake = lamp(false, false);
  const clear = lamp(true, false),
    cloudy = lamp(true, true);
  const dark = new T.MeshStandardMaterial({
    color: 0x353640,
    roughness: 0.42,
    side: T.DoubleSide,
  });
  function fascia(
    front: boolean,
    face: (u: number, z: number, lift?: number) => Point,
  ) {
    const dir = front ? 1 : -1;
    const insert = (
      panel: Surface,
      material: T.Material,
      edge = black,
      r = 0.006,
    ) => {
      const mesh = surface(car, material, 40, 16, panel);
      border(car, edge, panel, r);
      return mesh;
    };
    const stripe = (fn: (t: number) => Point, r = 0.003, m = black) =>
      seam(
        car,
        m,
        Array.from({ length: 37 }, (_, i) => fn(i / 36)),
        r,
      );
    const decal = (
      mat: T.Material,
      geo: T.BufferGeometry,
      x: number,
      y: number,
      z: number,
    ) => {
      const m = new T.Mesh(geo, mat);
      m.rotation.set(Math.PI / 2, front ? Math.PI : 0, 0);
      m.position.set(x, y, z);
      car.add(m);
      return m;
    };
    for (const side of [-1, 1]) {
      if (front) {
        // Right-hand lens has yellowed and collected condensation.
        const lens = insert(
          (u, v) => {
            const t = mix(
              0.05 * (2 * v - 1) ** 4,
              1 - 0.055 * (2 * v - 1) ** 4,
              u,
            );
            const x = mix(0.623 + 0.077 * v, 0.999, t);
            const z = mix(
              0.58 + 0.158 * t * t,
              0.746 + 0.042 * t + 0.063 * Math.sin(Math.PI * t) ** 0.8,
              v,
            );
            return face(side * x, z, 0.006 + 0.014 * Math.sin(v * Math.PI));
          },
          side === 1 ? cloudy : clear,
        );
        lens.name = side === 1 ? 'headlight-cloudy' : 'headlight-clear';
        insert(
          (u, v) =>
            face(
              side * mix(0.613 - 0.03 * v, 0.91 + 0.026 * v, u),
              0.254 + 0.051 * u + 0.091 * v,
              0.014,
            ),
          dark,
        );
        for (const z of [0.28, 0.307, 0.334])
          stripe(
            (t) => face(side * (0.61 + 0.29 * t), z + 0.047 * t, 0.024),
            0.004,
            chrome,
          );
        insert(
          (u, v) =>
            face(
              side *
                (0.794 + 0.087 * (2 * u - 1) * Math.sqrt(1 - (2 * v - 1) ** 2)),
              0.295 + 0.089 * v,
              0.032,
            ),
          chrome,
          black,
          0.004,
        );
      } else {
        const tail = insert((u, v) => {
          const t = mix(
            0.034 * (2 * v - 1) ** 6,
            1 - 0.035 * (2 * v - 1) ** 6,
            u,
          );
          return face(
            side * mix(0.63 + 0.147 * v, 0.999, t),
            mix(0.62 + 0.064 * t ** 2, 0.924 - 0.076 * t * t, v),
            0.007 + 0.011 * Math.sin(Math.PI * v),
          );
        }, brake);
        tail.name = 'brake-light';
        seam(
          car,
          black,
          [
            [0.0, 0.55],
            [0.41, 0.55],
            [0.55, 0.565],
            [0.63, 0.64],
            [0.76, 0.903],
            [0.81, 0.99],
          ].map(([x, z]) => face(side * x, z, 0.005)),
          0.004,
        );
        for (let i = 0; i < 4; i++)
          stripe(
            (t) =>
              face(
                side * (0.62 + 0.102 * t + 0.013 * i),
                0.33 + 0.009 * i + 0.002 * Math.sin(12 * t + i),
                0.004,
              ),
            0.0013,
            dark,
          );
      }
    }
    if (front) {
      stripe(
        (t) => face((2 * t - 1) * 0.7, 0.778 + 0.012 * (2 * t - 1) ** 4, 0.003),
        0.003,
        black,
      );
      const grille: Surface = (u, v) =>
        face(
          (2 * u - 1) * (0.52 + 0.061 * v - 0.016 * (2 * v - 1) ** 8),
          0.535 + 0.218 * v + 0.008 * (2 * u - 1) ** 2,
          0.013,
        );
      insert(grille, black, chrome, 0.013);
      for (let i = 1; i <= 6; i++)
        stripe(
          (t) =>
            face((2 * t - 1) * (0.52 + 0.008 * i), 0.535 + i * 0.032, 0.028),
          0.008,
          chrome,
        );
      for (let i = -7; i <= 7; i++)
        stripe((t) => face(i * 0.07, 0.545 + t * 0.195, 0.021), 0.004, dark);
      for (const side of [-1, 1]) {
        const [x, y, z] = face(side * 0.345, 0.65, 0.046);
        decal(flag, new T.PlaneGeometry(0.119, 0.079), x, y, z);
      }
      insert(
        (u, v) =>
          face((2 * u - 1) * (0.406 + 0.118 * v), 0.213 + 0.131 * v, 0.017),
        black,
      );
      for (const z of [0.234, 0.265, 0.296, 0.327])
        stripe(
          (t) => face((2 * t - 1) * (0.41 + 0.65 * (z - 0.23)), z, 0.024),
          0.006,
          dark,
        );
    } else {
      stripe(
        (t) => face((2 * t - 1) * 0.97, 0.51 + 0.018 * (2 * t - 1) ** 4, 0.005),
        0.005,
        dark,
      );
      const pipe = new T.Mesh(
        new T.CylinderGeometry(0.037, 0.037, 0.22, 28, 1, true),
        dark,
      );
      pipe.position.set(-0.47, -2.15, 0.175);
      car.add(pipe);
      decal(black, new T.CircleGeometry(0.035, 26), -0.47, -2.261, 0.175);
    }
    const z = front ? 0.65 : 0.808,
      y = face(0, z, front ? 0.06 : 0.022)[1];
    const ring = new T.Mesh(new T.TorusGeometry(0.058, 0.009, 10, 48), chrome);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, y, z);
    car.add(ring);
    decal(badge, new T.CircleGeometry(0.055, 48), 0, y + dir * 0.003, z);
    const pz = front ? 0.405 : 0.294,
      py = face(0, pz, 0.038)[1];
    solid(car, black, [0.666, 0.034, 0.166], [0, py, pz], 0.012);
    decal(plate, new T.PlaneGeometry(0.65, 0.16), 0, py + dir * 0.019, pz);
  }
  return {
    fascia,
    flash(on: boolean) {
      clear.emissiveIntensity = on ? 5.2 : 0.13;
      cloudy.emissiveIntensity = on ? 2.1 : 0.085;
    },
  };
}
