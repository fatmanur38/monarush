import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCar, disposeCar, vehicles, type Vehicle } from '../lib/car';
import { carLighting } from '../lib/carFinish';

const choices = Object.keys(vehicles) as Vehicle[];

export default function Garage({
  onClose,
  vehicle,
  choose,
}: {
  onClose: () => void;
  vehicle: Vehicle;
  choose: (v: Vehicle) => void;
}) {
  const error = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const container = ref.current!;
    const previous = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#121922');
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.up.set(0, 0, 1);
    camera.position.set(3.6, vehicle === 'rio' ? -4.8 : 5.1, 2.16);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    container.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0.79);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = 3;
    controls.maxDistance = 22;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.update();
    carLighting(scene);
    if (error.current) error.current.textContent = '';
    const car = buildCar(vehicle, () => {
      if (error.current && car.userData.failed)
        error.current.textContent =
          'Corolla yüklenemedi. Geçici olarak Rio gösteriliyor. Garajı yeniden açarak deneyin.';
    });
    scene.add(car);
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(8, 64),
      new THREE.MeshStandardMaterial({ color: 0x252e3a, roughness: 0.8 }),
    );
    ground.position.z = -0.01;
    scene.add(ground);
    const resize = new ResizeObserver(() => {
      const { width, height } = container.getBoundingClientRect();
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.position
        .sub(controls.target)
        .setLength(Math.max(6.3, 7.4 / camera.aspect))
        .add(controls.target);
      camera.updateProjectionMatrix();
    });
    resize.observe(container);
    let raf = 0;
    function draw() {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(draw);
    }
    draw();
    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      controls.dispose();
      disposeCar(car);
      scene.environment?.dispose();
      ground.geometry.dispose();
      ground.material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      previous?.focus();
    };
  }, [vehicle]);
  return (
    <div
      className="garage"
      lang="tr"
      role="dialog"
      aria-modal="true"
      aria-labelledby="garage-title"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
        if (e.key === 'Tab') {
          const buttons = Array.from(
            e.currentTarget.querySelectorAll('button'),
          );
          const next =
            (buttons.indexOf(document.activeElement as HTMLButtonElement) +
              (e.shiftKey ? -1 : 1) +
              buttons.length) %
            buttons.length;
          e.preventDefault();
          buttons[next].focus();
        }
      }}
      onKeyUp={(e) => e.stopPropagation()}
    >
      <div ref={ref} className="garage-canvas" />
      <div className="garage-info">
        <span>
          GARAJ / {String(choices.indexOf(vehicle) + 1).padStart(2, '0')}
        </span>
        <h2 id="garage-title">{vehicles[vehicle].name}</h2>
        <div className="plate">
          <b>TR</b>
          {vehicles[vehicle].plate}
        </div>
        {vehicle === 'corolla' && (
          <small>Blender Boy · CC BY-SA 4.0 · Uyarlama</small>
        )}
        <div ref={error} role="status" />
        <p>Döndürmek için sürükle, yaklaşmak için kaydır</p>
      </div>
      <div className="vehicle-picker">
        {choices.map((v) => (
          <button
            key={v}
            aria-pressed={vehicle === v}
            onClick={() => choose(v)}
          >
            <i style={{ background: vehicles[v].color }} />
            {vehicles[v].name}
          </button>
        ))}
      </div>
      <button ref={close} className="back-btn garage-close" onClick={onClose}>
        Garajı kapat ✕
      </button>
    </div>
  );
}
