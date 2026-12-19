import * as THREE from 'three';

type Brush = CanvasRenderingContext2D;

export function pattern(w: number, h: number, draw: (ctx: Brush) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}

export function grain(c: Brush, strength: number) {
  const { width: w, height: h } = c.canvas;
  const image = c.getImageData(0, 0, w, h);
  const r = randomSequence(32);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = (r() + r() - 1) * strength;
    for (let a = 0; a < 3; a++) image.data[i + a] += v;
  }
  c.putImageData(image, 0, 0);
}

// One repeat is four bays by two floors. UVs are assigned in metres per
// facade instead of screen pixels, so the floor count survives a zoom.
function facade(style: number) {
  return pattern(512, 256, (c) => {
    const r = randomSequence(style + 3);
    const rect = (x: number, y: number, w: number, h: number, color: string) => {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    };
    rect(0, 0, 512, 256, '#f8f6f0');
    for (let row = 0; row < 2; row++) {
      const top = row * 128;
      rect(0, top, 512, 5, '#ffffff');
      rect(0, top + 5, 512, 8, '#0002');
      for (let j = 0; j < 4; j++) {
        const x = j * 128,
          y = top + 24;
        const w = style === 2 ? 106 : j % 2 ? 85 : 74;
        const left = x + (128 - w) / 2;
        if ((style === 0 && j % 2) || (style === 1 && (j === 1 || j === 2))) rect(x, top, 128, 128, '#80423672');
        if (style === 2) rect(x, top + 15, 128, 84, '#60595478');
        if (style === 3) rect(x, top, 9, 128, '#7d725d77');
        rect(left - 4, y - 5, w + 8, 75, '#474145');
        rect(left - 2, y - 1, w + 4, 68, '#fffef9');
        rect(left + 2, y + 3, w - 4, 60, '#243949');
        const sky = c.createLinearGradient(0, y, 0, y + 58);
        sky.addColorStop(0, '#7691a4');
        sky.addColorStop(1, r() < 0.5 ? '#38485d' : '#202f40');
        c.fillStyle = sky;
        c.fillRect(left + 4, y + 5, w - 8, 55);
        if (r() < 0.72) {
          rect(left + 5, y + 6, 7 + r() * 22, 54, '#eee5cb99');
          rect(left + w - 14, y + 6, 9, 54, '#eee5cb99');
        }
        if (r() < 0.32) rect(left + 3, y + 4, w - 6, 10 + r() * 46, '#dcd9cf');
        for (const u of [0.33, 0.66]) rect(left + w * u, y + 3, 3, 60, '#ede9df');
        rect(left, y + 17, w, 2, '#eeeae1');
        rect(left - 5, y + 66, w + 10, 4, '#fff');
        rect(left - 5, y + 70, w + 10, 6, '#32261c59');
        if (r() < 0.25) {
          rect(left + 5, y + 78, 31, 19, '#51494566');
          rect(left + 5, y + 76, 30, 17, '#ece9df');
          c.fillStyle = '#746e64';
          c.beginPath();
          c.arc(left + 15, y + 84, 7, 0, 2 * Math.PI);
          c.fill();
        }
      }
    }
    grain(c, 8);
  });
}

export function streetMaterials() {
  const material = (map: THREE.Texture | null = null) =>
    new THREE.MeshBasicMaterial({
      side: THREE.DoubleSide,
      vertexColors: true,
      map,
    });
  const asphalt = pattern(512, 512, (c) => {
    c.fillStyle = '#56595d';
    c.fillRect(0, 0, 512, 512);
    const r = randomSequence(123);
    for (let i = 0; i < 80; i++) {
      c.fillStyle = r() < 0.5 ? '#ffefcb07' : '#090b1508';
      c.beginPath();
      c.arc(r() * 512, r() * 512, r() * 60, 0, 2 * Math.PI);
      c.fill();
    }
    grain(c, 40);
  });
  const pavement = pattern(256, 256, (c) => {
    const r = randomSequence(15);
    c.fillStyle = '#8e867d';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8; i++)
      for (let j = -1; j < 4; j++) {
        c.fillStyle = ['#c8c4b9', '#c2bdb1', '#d2cabe', '#bcb7ad'][Math.floor(r() * 4)];
        c.fillRect(j * 64 + (i % 2) * 32, i * 32, 62, 30);
      }
    grain(c, 22);
  });
  const grass = pattern(256, 256, (c) => {
    c.fillStyle = '#819550';
    c.fillRect(0, 0, 256, 256);
    grain(c, 62);
  });
  const shop = pattern(512, 128, (c) => {
    const glass = c.createLinearGradient(0, 24, 0, 128);
    glass.addColorStop(0, '#161e2b');
    glass.addColorStop(0.6, '#566773');
    glass.addColorStop(1, '#202331');
    c.fillStyle = glass;
    c.fillRect(0, 0, 512, 128);
    const r = randomSequence(117);
    for (let x = 0; x < 512; x += 128) {
      c.fillStyle = '#f7dfb6';
      c.fillRect(x + 9, 34, 100, 3);
      for (let i = 0; i < 18; i++) {
        c.fillStyle = ['#eddba782', '#92534c88', '#ded9cd99', '#314058a5'][i % 4];
        c.fillRect(x + 8 + r() * 108, 64 + r() * 44, 5 + r() * 9, 13);
      }
      c.fillStyle = '#303038';
      c.fillRect(x, 0, 6, 128);
      c.fillRect(x + 89, 0, 5, 128);
      c.fillStyle = '#dedbd2';
      c.fillRect(x, 0, 4, 128);
      c.fillRect(x + 95, 72, 2, 24);
    }
    grain(c, 8);
  });
  return {
    plain: material(),
    dial: new THREE.MeshBasicMaterial({
      map: clockFace(),
      vertexColors: true,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    }),
    stone: material(
      pattern(256, 256, (c) => {
        const r = randomSequence(77);
        c.fillStyle = '#a4907e';
        c.fillRect(0, 0, 256, 256);
        for (let row = 0; row < 8; row++)
          for (let col = -1; col < 4; col++) {
            const v = 208 + Math.round(22 * r());
            c.fillStyle = 'rgb(' + v + ',' + (v - 16) + ',' + (v - 37) + ')';
            c.fillRect(col * 64 + (row % 2) * 32, row * 32, 63, 31);
          }
        grain(c, 22);
      }),
    ),
    asphalt: material(asphalt),
    pavement: material(pavement),
    grass: material(grass),
    shop: material(shop),
    ...Object.fromEntries([0, 1, 2, 3].map((i) => ['wall' + i, material(facade(i))])),
  };
}

// Each sign has its own cell. Names come from the nearest mapped business
// where available. Generic shop categories fill unlabelled ground floors.
export const SHOP_TYPES = [
  'ECZANE',
  'FIRIN',
  'LOKANTA',
  'KİTAPEVİ',
  'ÇİÇEKÇİ',
  'MARKET',
  'KAFE',
  'PASTANE',
  'MOBİLYA',
  'OPTİK',
  'TERZİ',
  'BERBER',
];
export function signAtlas(names: string[]) {
  const map = pattern(2048, 2048, (c) => {
    const backgrounds = ['#284956', '#2a353d', '#813632', '#255758', '#493d3a', '#283953', '#824d28'];
    names.slice(0, 512).forEach((label, i) => {
      const x = (i % 8) * 256,
        y = Math.floor(i / 8) * 32;
      c.fillStyle = label.includes('ECZANE') ? '#bb2021' : backgrounds[i % backgrounds.length];
      c.fillRect(x, y, 256, 32);
      c.fillStyle = '#fff6df';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = 'bold 21px Arial';
      c.fillText(label, x + 128, y + 17, 233);
    });
  });
  return new THREE.MeshBasicMaterial({ map, vertexColors: true, side: THREE.DoubleSide });
}

export function leaves() {
  const map = pattern(256, 256, (c) => {
    const r = randomSequence(778);
    for (let i = 0; i < 95; i++) {
      const a = r() * 2 * Math.PI,
        rad = 88 * Math.sqrt(r());
      const x = 128 + Math.cos(a) * rad,
        y = 128 + Math.sin(a) * rad;
      const shade = 0.48 + 0.13 * r() + 0.41 * (1 - y / 256);
      for (let j = 0; j < 70; j++) {
        const v = shade * (0.66 + 0.62 * r());
        c.fillStyle = 'rgb(' + Math.floor(199 * v) + ',' + Math.floor(215 * v) + ',' + Math.floor(125 * v) + ')';
        c.beginPath();
        c.ellipse(
          x + 57 * (r() - 0.5),
          y + 53 * (r() - 0.5),
          2 + 6 * r(),
          1.5 + 3.4 * r(),
          r() * Math.PI,
          0,
          2 * Math.PI,
        );
        c.fill();
      }
    }
  });
  return new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: 0.36, side: THREE.DoubleSide });
}

// Four faces share one dial. Reading is fixed, as in the municipal reference.
function clockFace() {
  return pattern(256, 256, (c) => {
    c.translate(128, 128);
    for (const [r, fill] of [
      [126, '#78442a'],
      [118, '#b4713c'],
      [108, '#402820'],
      [101, '#fff9e8'],
    ] as const) {
      c.fillStyle = fill;
      c.beginPath();
      c.arc(0, 0, r, 0, 2 * Math.PI);
      c.fill();
    }
    c.fillStyle = '#2c2426';
    c.font = 'bold 28px Georgia';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 60; i++) {
      const a = (i * Math.PI) / 30;
      if (i % 5 === 0) c.fillText(String(i / 5 || 12), 76 * Math.sin(a), -76 * Math.cos(a));
      c.save();
      c.rotate(a);
      c.fillRect(-1, -99, 2, i % 5 === 0 ? 8 : 4);
      c.restore();
    }
    for (const [a, h] of [
      [0.98, 88],
      [3.23, 57],
    ]) {
      c.save();
      c.rotate(a);
      c.fillRect(-5, -h, 10, h + 12);
      c.restore();
    }
  });
}
