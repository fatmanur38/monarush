import * as THREE from 'three';

type Brush = CanvasRenderingContext2D;

export function texture(width: number, height: number, draw: (ctx: Brush) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Bands of light and dark give curved metal and glass readable reflections
// in both the map and the garage. Three's equirectangular maps are Y-up.
export function carLighting(scene: THREE.Scene) {
  const env = texture(512, 256, c => {
    const sky = c.createLinearGradient(0, 0, 0, 256);
    for (const [y, colour] of [
      [0, '#8ca1c0'], [0.31, '#e3e8f6'], [0.44, '#ffffff'], [0.47, '#e8ecf0'],
      [0.48, '#454754'], [0.54, '#212531'], [0.59, '#a7a4a0'], [0.74, '#454852'], [1, '#252732'],
    ] as const) sky.addColorStop(y, colour);
    c.fillStyle = sky;
    c.fillRect(0, 0, 512, 256);
    for (const x of [18, 144, 265, 396]) {
      c.fillStyle = '#5e6982'; c.fillRect(x, 62, 70, 23);
      c.fillStyle = 'white'; c.fillRect(x, 86, 76, 19);
      c.fillRect(x + 38, 116, 14, 28);
    }
  });
  env.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = env;
  scene.environmentRotation.x = Math.PI / 2;
  scene.environmentIntensity = 1.15;
  const sun = new THREE.DirectionalLight(0xfff4e5, 1.8);
  sun.position.set(-3, -4, 7);
  const rim = new THREE.DirectionalLight(0xd5e4ff, 1.35);
  rim.position.set(4, 3, 5);
  scene.add(sun, rim, new THREE.AmbientLight(0xffffff, 0.32));
}

export function contactShadow() {
  const map = texture(256, 512, c => {
    c.filter = 'blur(13px)';
    c.fillStyle = '#000b';
    c.beginPath(); c.roundRect(35, 36, 186, 440, 48); c.fill();
    c.fillStyle = 'black';
    for (const x of [47, 209]) for (const y of [125, 387]) {
      c.beginPath(); c.ellipse(x, y, 21, 40, 0, 0, Math.PI * 2); c.fill();
    }
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.42, 5.08),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  mesh.position.z = 0.013;
  mesh.renderOrder = -2;
  return mesh;
}

export function plateMap(number = "06 DHF 54", dealer = "ASYA OTO") {
  return texture(1024, 256, c => {
    c.fillStyle = '#101014'; c.fillRect(0, 0, 1024, 256);
    c.fillStyle = '#f6f6ef'; c.fillRect(12, 12, 1000, 190);
    c.fillStyle = '#192e80'; c.fillRect(12, 12, 89, 190);
    c.textAlign = 'center';
    c.fillStyle = 'white'; c.font = 'bold 41px Arial'; c.fillText('TR', 56, 180);
    c.font = 'bold 38px Arial'; c.fillText(dealer, 512, 241);
    c.font = 'bold 23px Arial'; c.fillText(dealer==='ASYA OTO'?'KAYSERİ':'', 94, 236);
    c.fillStyle = '#101014'; c.font = 'bold 181px Arial';
    c.fillText(number, 556, 170, 886);
  });
}

export function badgeMap() {
  return texture(256, 128, c => {
    c.fillStyle = '#ccd3dc'; c.beginPath(); c.ellipse(128,64,127,63,0,0,Math.PI*2); c.fill();
    c.fillStyle = '#13141b'; c.beginPath(); c.ellipse(128,64,118,55,0,0,Math.PI*2); c.fill();
    c.textAlign = 'center'; c.fillStyle = '#edf1fa';
    c.font = 'bold 87px Arial'; c.fillText('KIA',128,96,202);
  });
}

export function grilleMap() {
  return texture(1024, 256, c => {
    c.fillStyle = '#08090e'; c.fillRect(0,0,1024,256);
    c.lineWidth = 3;
    for (let j = 0; j <= 12; j++) for (let i = -1; i <= 22; i++) {
      const x = i * 48 + (j % 2) * 24, y = j * 22;
      c.strokeStyle = '#40434a'; c.beginPath(); c.moveTo(x-23,y); c.lineTo(x-11,y-11);
      c.lineTo(x+11,y-11); c.lineTo(x+23,y); c.stroke();
      c.strokeStyle = '#24262c'; c.beginPath(); c.moveTo(x-23,y); c.lineTo(x-11,y+11);
      c.lineTo(x+11,y+11); c.lineTo(x+23,y); c.stroke();
    }
  });
}

/** Lens artwork in local UV space, from the inner corner towards the fender. */
export function lensMap(front: boolean) {
  return texture(512, 256, c => {
    const silver = c.createLinearGradient(0,0,0,256);
    ['#252639','#c4c5d0','#494959','#f5f6ff','#66687a','#fbfdff','#202334']
      .forEach((t,i) => silver.addColorStop(i/6,t));
    c.fillStyle = silver; c.fillRect(0,0,512,256);
    if (front) {
      for (const [x,y,r] of [[168,170,113],[366,147,76]]) {
        const reflector = c.createRadialGradient(x,y,4,x,y,r);
        ['#fff','#ffffd9','#747886','#edecf0','#65646d','#1c1b23'].forEach((t,i) => reflector.addColorStop(i/5,t));
        c.fillStyle = reflector; c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
        c.strokeStyle = '#ffffffab'; c.lineWidth = 3;
        for (let i = 0; i < 24; i++) {
          const a = i * Math.PI / 12;
          c.beginPath(); c.moveTo(x+Math.cos(a)*r*0.56,y+Math.sin(a)*r*0.56);
          c.lineTo(x+Math.cos(a)*r*0.89,y+Math.sin(a)*r*0.89); c.stroke();
        }
      }
      const amber = c.createRadialGradient(292,50,3,292,50,190);
      amber.addColorStop(0,'#fffed4'); amber.addColorStop(0.45,'#ffbc32'); amber.addColorStop(1,'#e85b0a');
      c.fillStyle = amber; c.beginPath(); c.moveTo(16,36); c.lineTo(0,0); c.lineTo(512,0);
      c.lineTo(512,65); c.quadraticCurveTo(300,121,16,36); c.fill();
    } else {
      const red = c.createRadialGradient(304,113,35,304,113,252);
      red.addColorStop(0,'#ff3540'); red.addColorStop(0.55,'#da082b'); red.addColorStop(1,'#82051a');
      c.fillStyle = red; c.fillRect(0,0,512,256);
      c.fillStyle = silver; c.fillRect(10,20,125,182);
      c.fillStyle = '#471326'; c.fillRect(10,106,125,9);
      c.fillStyle = '#fff9'; c.fillRect(28,34,84,17);
      c.fillRect(28,136,84,19);
    }
    c.fillStyle = '#ffffff38';
    for (let i = 0; i < 512; i += 7) c.fillRect(i, 0, 2, 256);
    c.fillRect(0, 8, 512, 7);
  });
}

// The streets use baked colours. Project a soft pair of light pools onto
// the road so a flash also reads from the chase camera.
export function headlightBeams() {
  const map = texture(256, 256, (ctx) => {
    for (let y = 0; y < 256; y++) {
      const t = 1 - y / 255;
      const width = 11 + 64 * t;
      const alpha = Math.min(1, t * 10) * (1 - t) ** 1.6;
      for (const s of [-1, 1]) {
        const x = 128 + s * (23 + t * 20);
        const band = ctx.createLinearGradient(x - width, 0, x + width, 0);
        band.addColorStop(0, 'transparent');
        band.addColorStop(.5, `rgba(239,247,255,${alpha})`);
        band.addColorStop(1, 'transparent');
        ctx.fillStyle = band;
        ctx.fillRect(0, y, 256, 1);
      }
    }
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 10), new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .52,
  }));
  mesh.position.set(0, 7.06, .017);
  mesh.name = 'high-beams';
  mesh.visible = false;
  return mesh;
}
