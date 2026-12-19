import * as THREE from 'three';

/** Silver Kia Rio sedan interpretation of the reference. Metres, Z-up, front +Y. */
export function buildCar(): THREE.Group {
  const car = new THREE.Group();
  car.name = 'Kia Rio · 06 DHF 54';
  const paint = new THREE.MeshStandardMaterial({ color: 0xbac0c7, metalness: 0.78, roughness: 0.27 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.92 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x24313b, metalness: 0.45, roughness: 0.14, side: THREE.DoubleSide });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe1e5e9, metalness: 0.88, roughness: 0.2 });
  const red = new THREE.MeshStandardMaterial({ color: 0xae1723, emissive: 0xe22222, emissiveIntensity: 0.35, roughness: 0.25 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe8f0f5, emissive: 0xc9e1ff, emissiveIntensity: 0.28, roughness: 0.15 });
  const amber = new THREE.MeshStandardMaterial({ color: 0xe99838, roughness: 0.3 });

  function box(w: number, l: number, h: number, x: number, y: number, z: number, mat: THREE.Material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, l, h), mat);
    mesh.position.set(x, y, z);
    car.add(mesh);
    return mesh;
  }
  function panel(points: number[][], mat: THREE.Material) {
    const vertices: number[] = [];
    for (let i = 1; i < points.length - 1; i++) vertices.push(...points[0], ...points[i], ...points[i + 1]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, mat);
    car.add(mesh);
    return mesh;
  }
  function line(points: number[][], material = trim, radius = 0.008) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p as [number, number, number])));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 5, radius, 5, false), material);
    car.add(mesh);
  }
  // Bevelled body silhouette with actual wheel openings cut into both flanks.
  const outline = new THREE.Shape();
  outline.moveTo(-2.05, 0.39);
  outline.lineTo(-1.7, 0.39);
  outline.absarc(-1.3, 0.34, 0.405, Math.PI, 0, true);
  outline.lineTo(0.88, 0.39);
  outline.absarc(1.28, 0.34, 0.405, Math.PI, 0, true);
  outline.lineTo(2.08, 0.39);
  outline.lineTo(2.12, 0.7);
  outline.lineTo(1.95, 0.91);
  outline.lineTo(0.76, 1.02);
  outline.lineTo(-1.28, 1.04);
  outline.lineTo(-2.03, 0.99);
  outline.lineTo(-2.12, 0.73);
  outline.closePath();
  const bodyGeometry = new THREE.ExtrudeGeometry(outline, { depth: 1.58, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.045, bevelThickness: 0.045, curveSegments: 20 });
  // Shape XY -> world YZ, extrusion -> world X.
  bodyGeometry.applyMatrix4(new THREE.Matrix4().set(0,0,1,-0.79, 1,0,0,0, 0,1,0,0, 0,0,0,1));
  car.add(new THREE.Mesh(bodyGeometry, paint));
  box(1.42, 3.65, 0.12, 0, 0, 0.3, trim);

  // Sloped cabin: wide beltline, narrower gently crowned roof, sedan boot.
  const bottom = [[-0.77,-1.38,1.03],[0.77,-1.38,1.03],[0.77,0.8,1.03],[-0.77,0.8,1.03]];
  const top = [[-0.63,-0.94,1.46],[0.63,-0.94,1.46],[0.63,0.13,1.49],[-0.63,0.13,1.49]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    panel([bottom[i], bottom[j], top[j], top[i]], paint);
  }
  panel([top[0], top[1], top[2], top[3]], paint);
  // Glass inset leaves visible A/B/C pillars and silver window surrounds.
  const windshieldY = (z: number) => 0.8 - (z - 1.03) * 0.67 / 0.46 + 0.009;
  const rearWindowY = (z: number) => -1.38 + (z - 1.03) * 0.44 / 0.43 - 0.009;
  panel([[-0.69,windshieldY(1.065),1.065],[-0.59,windshieldY(1.455),1.455],[0.59,windshieldY(1.455),1.455],[0.69,windshieldY(1.065),1.065]], glass);
  panel([[0.68,rearWindowY(1.07),1.07],[0.57,rearWindowY(1.425),1.425],[-0.57,rearWindowY(1.425),1.425],[-0.68,rearWindowY(1.07),1.07]], glass);
  for (const side of [-1, 1]) {
    const x = (z: number) => side * (0.77 - (z - 1.03) * 0.326 + 0.007);
    const sidePanel = (yz: number[][], mat: THREE.Material) => {
      const pts = yz.map(([y,z]) => [x(z),y,z]);
      panel(side === -1 ? pts.reverse() : pts, mat);
    };
    sidePanel([[-0.22,1.085],[0.69,1.085],[0.09,1.442],[-0.22,1.426]], glass);
    sidePanel([[-1.24,1.085],[-0.31,1.085],[-0.31,1.425],[-0.89,1.413]], glass);
    // Door shut lines, black rubbing strip, chrome handles and mirrors.
    for (const y of [-1.05,-0.26,0.7]) line([[side*0.82,y,0.47],[side*0.838,y,0.72],[side*0.813,y,1.025]]);
    line([[side*0.835,-1.89,0.67],[side*0.846,0,0.64],[side*0.83,1.83,0.67]], trim, 0.025);
    for (const y of [-0.83,0.04]) box(0.032,0.19,0.045,side*0.84,y,0.99,chrome);
    const mirror = box(0.22,0.29,0.12,side*0.9,0.58,1.12,paint);
    mirror.rotation.z = side * -0.14;
    box(0.17,0.018,0.08,side*0.92,0.435,1.12,glass);
    line([[side*0.78,-1.34,1.055],[side*0.65,-0.94,1.455],[side*0.65,0.13,1.485],[side*0.78,0.77,1.055]], chrome, 0.012);
  }
  // Bonnet and boot seams.
  for (const side of [-1,1]) line([[side*0.63,0.83,1.033],[side*0.59,1.55,0.965],[side*0.56,1.94,0.93]]);
  line([[-0.68,-1.4,1.065],[0,-1.44,1.067],[0.68,-1.4,1.065]]);
  line([[-0.7,-1.97,1.01],[0,-2.015,1.01],[0.7,-1.97,1.01]]);
  // Front grille, lower intake and individual grille slats.
  box(0.86,0.045,0.21,0,2.075,0.79,chrome);
  box(0.81,0.05,0.16,0,2.101,0.79,trim);
  box(1.12,0.045,0.18,0,2.12,0.48,trim);
  for (let i=-5;i<=5;i++) box(0.018,0.012,0.13,i*0.067,2.132,0.79,rubber);
  for (const side of [-1,1]) {
    const lamp = box(0.4,0.065,0.2,side*0.61,2.04,0.85,white);
    lamp.rotation.y = side * -0.13;
    box(0.065,0.07,0.16,side*0.78,2.045,0.85,amber);
    box(0.23,0.05,0.14,side*0.66,2.1,0.48,trim);
    box(0.12,0.06,0.075,side*0.66,2.13,0.48,white);
    box(0.37,0.065,0.24,side*0.625,-2.075,0.88,red);
    box(0.12,0.075,0.17,side*0.51,-2.08,0.87,white);
    box(0.18,0.04,0.045,side*0.64,-2.12,0.47,red);
  }
  box(1.43,0.07,0.13,0,-2.1,0.39,trim);

  function label(text: string, width: number, height: number, y: number, z: number, front: boolean, plate = false) {
    const canvas = document.createElement('canvas');
    canvas.width = plate ? 1024 : 256;
    canvas.height = plate ? 224 : 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = plate ? '#f7f7ee' : '#25282c';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.strokeStyle = '#222'; ctx.lineWidth = 12;
    ctx.strokeRect(6,6,canvas.width-12,canvas.height-12);
    if (plate) {
      ctx.fillStyle = '#174aaf'; ctx.fillRect(12,12,90,200);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 40px Arial'; ctx.textAlign = 'center'; ctx.fillText('TR',57,174);
    }
    ctx.fillStyle = plate ? '#101216' : '#eee';
    ctx.font = plate ? 'bold 138px Arial' : 'italic bold 80px Arial';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text,plate ? 562 : 128,canvas.height/2+5,plate ? 865 : 238);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture}));
    mesh.rotation.x = Math.PI/2;
    if (front) mesh.rotation.y = Math.PI;
    mesh.position.set(0,y,z);
    car.add(mesh);
  }
  for (const front of [true,false]) {
    const y = front ? 2.17 : -2.18;
    box(0.59,0.035,0.145,0,y,front ? 0.635 : 0.76,trim);
    label('06 DHF 54',0.55,0.12,y+(front ? 0.02 : -0.02),front ? 0.635 : 0.76,front,true);
    label('KIA',0.16,0.078,front ? 2.14 : -2.18,front ? 0.83 : 0.99,front);
  }
  // Exhaust and aerial.
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.048,0.048,0.19,16,1,true),chrome);
  exhaust.position.set(0.51,-2.15,0.29); car.add(exhaust);
  line([[0,-0.82,1.48],[0,-1.02,1.79]],trim,0.009);

  for (const sx of [-1,1]) for (const y of [-1.3,1.28]) {
    const wheel = new THREE.Group(); wheel.name = 'wheel';
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.325,0.325,0.22,32),rubber);
    tire.rotation.z = Math.PI/2; wheel.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.235,0.235,0.23,32),trim);
    rim.rotation.z = Math.PI/2; wheel.add(rim);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.222,0.018,8,32),chrome);
    ring.rotation.y = Math.PI/2; ring.position.x = sx*0.123; wheel.add(ring);
    for (let i=0;i<8;i++) {
      const angle = i*Math.PI/4;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.025,0.18,0.038),chrome);
      spoke.position.set(sx*0.126,Math.cos(angle)*0.12,Math.sin(angle)*0.12);
      spoke.rotation.x = angle; wheel.add(spoke);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.065,0.065,0.26,16),chrome);
    hub.rotation.z = Math.PI/2; wheel.add(hub);
    wheel.position.set(sx*0.785,y,0.335); car.add(wheel);
  }
  return car;
}

/** Release model textures as well as geometry when a map or preview closes. */
export function disposeCar(car: THREE.Object3D) {
  car.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.geometry.dispose();
    for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      if ('map' in material && material.map instanceof THREE.Texture) material.map.dispose();
      material.dispose();
    }
  });
}
