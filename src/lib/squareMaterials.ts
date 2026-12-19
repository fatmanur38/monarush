import * as THREE from 'three';
import { pattern, grain, randomSequence } from './streetMaterials';

// Finishes are drawn locally. No municipal photographs are redistributed.
export function squareMaterials() {
  function finish(map: THREE.Texture, cutout = false) {
    return new THREE.MeshBasicMaterial({
      map,
      vertexColors: true,
      side: THREE.DoubleSide,
      alphaTest: cutout ? 0.45 : 0,
    });
  }
  function label(text: string, bg: string, color = '#fff') {
    return finish(
      pattern(512, 96, (c) => {
        c.fillStyle = bg;
        c.fillRect(0, 0, 512, 96);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = 'bold 50px Arial';
        c.fillStyle = color;
        c.fillText(text, 256, 51, 490);
      }),
    );
  }
  const masonry = pattern(512, 512, (c) => {
    const r = randomSequence(557);
    c.fillStyle = '#393633';
    c.fillRect(0, 0, 512, 512);
    for (let j = 0; j < 12; j++) {
      let x = j % 2 ? -35 : 0;
      while (x < 512) {
        const w = Math.floor(49 + r() * 74),
          y = (j * 512) / 12;
        const v = Math.round(78 + r() * 58);
        c.fillStyle = 'rgb(' + v + ',' + (v - 7) + ',' + (v - 12) + ')';
        c.fillRect(x + 1, y + 1, w - 2, 40);
        c.fillStyle = '#fff3dc49';
        c.fillRect(x + 1, y + 1, w - 3, 2);
        c.fillStyle = '#191a2259';
        c.fillRect(x + 1, y + 39, w - 3, 3);
        x += w;
      }
    }
    grain(c, 42);
  });
  const paving = pattern(512, 512, (c) => {
    const r = randomSequence(77);
    c.fillStyle = '#858688';
    c.fillRect(0, 0, 512, 512);
    for (let j = 0; j < 16; j++)
      for (let i = 0; i < 8; i++) {
        const v = Math.floor((j === 0 ? 133 : i === 0 ? 155 : 177) + r() * 15);
        c.fillStyle = 'rgb(' + v + ',' + (v - 1) + ',' + (v - 3) + ')';
        c.fillRect(i * 64, j * 32, 63, 31);
      }
    grain(c, 16);
  });
  const flag = pattern(384, 256, (c) => {
    c.fillStyle = '#d41028';
    c.fillRect(0, 0, 384, 256);
    for (const [x, r, color] of [
      [128, 64, 'white'],
      [144, 51.2, '#d41028'],
    ] as const) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, 128, r, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = 'white';
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5,
        r = i % 2 ? 12.2 : 32;
      c.lineTo(212 - Math.cos(a) * r, 128 + Math.sin(a) * r);
    }
    c.fill();
  });
  const window = pattern(128, 256, (c) => {
    c.fillStyle = '#55463e';
    c.beginPath();
    c.moveTo(0, 256);
    c.lineTo(0, 80);
    c.quadraticCurveTo(0, 37, 64, 0);
    c.quadraticCurveTo(128, 37, 128, 80);
    c.lineTo(128, 256);
    c.fill();
    c.clip();
    c.fillStyle = '#394753';
    c.fillRect(8, 14, 112, 235);
    c.fillStyle = '#ae9f8b';
    for (let i = 0; i <= 4; i++) c.fillRect(i * 31, 0, 4, 256);
    for (let i = 1; i <= 7; i++) c.fillRect(0, i * 32, 128, 4);
  });
  return {
    basalt: finish(masonry),
    squareStone: finish(paving),
    flag: finish(flag),
    arch: finish(window, true),
    station: label('Cumhuriyet Meydanı', '#125172'),
    bazaar: label('YERALTI ÇARŞISI', '#243545'),
    lift: label('YERALTI ÇARŞISI ASANSÖRÜ', '#242832'),
    museum: label('KAYSERİ KALESİ', '#503e31', '#ffe4bd'),
    tramLine: label('T1    ORGANİZE', '#181b20', '#ffb336'),
    madrasa: label('SAHABİYE MEDRESESİ', '#4d3e34', '#f6ddbb'),
  };
}
