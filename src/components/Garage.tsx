import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCar, disposeCar } from '../lib/car';

export default function Garage({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const container = ref.current!;
    const previous = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#121922');
    const camera = new THREE.PerspectiveCamera(38,1,0.1,100);
    camera.up.set(0,0,1); camera.position.set(5,-7,3.5);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera,renderer.domElement);
    controls.target.set(0,0,0.8); controls.enableDamping = true;
    controls.minDistance = 3; controls.maxDistance = 12; controls.maxPolarAngle = Math.PI/2 - 0.03;
    controls.update();
    scene.add(new THREE.HemisphereLight(0xe9f2ff,0x4b5261,3));
    for (const [x,y,z,power] of [[4,3,7,4],[-4,-3,5,3]]) {
      const light = new THREE.DirectionalLight(0xffffff,power); light.position.set(x,y,z); scene.add(light);
    }
    const car = buildCar(); scene.add(car);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(8,64),new THREE.MeshStandardMaterial({color:0x252e3a,roughness:0.8}));
    ground.position.z = -0.01; scene.add(ground);
    const resize = new ResizeObserver(() => {
      const {width,height} = container.getBoundingClientRect();
      renderer.setSize(width,height); camera.aspect = width/height; camera.updateProjectionMatrix();
    }); resize.observe(container);
    let raf = 0;
    function draw() { controls.update(); renderer.render(scene,camera); raf = requestAnimationFrame(draw); }
    draw();
    return () => { cancelAnimationFrame(raf); resize.disconnect(); controls.dispose(); disposeCar(car); ground.geometry.dispose(); ground.material.dispose(); renderer.dispose(); renderer.domElement.remove(); previous?.focus(); };
  },[]);
  return <div className="garage" role="dialog" aria-modal="true" aria-labelledby="garage-title" onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') onClose(); if (e.key === 'Tab') {e.preventDefault(); close.current?.focus();} }} onKeyUp={e => e.stopPropagation()}>
    <div ref={ref} className="garage-canvas" />
    <div className="garage-info"><span>ANA ARACIN</span><h2 id="garage-title">Kia Rio · Gümüş</h2><div className="plate"><b>TR</b>06 DHF 54</div><p>Fotoğraftan esinlenen 3B model · 500 km/sa</p><p>Sürükle: döndür · Kaydır: yakınlaş</p></div>
    <button ref={close} className="back-btn garage-close" onClick={onClose}>Sürüşe dön ✕</button>
  </div>;
}
