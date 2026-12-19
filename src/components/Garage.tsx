import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCar, disposeCar, vehicles, type Vehicle } from '../lib/car';
import { carLighting } from '../lib/carFinish';

import { configured, injected, market } from '../lib/vehicleOwnership';
import { formatEther } from '../../contracts/vehicles/chain.mjs';
import { catalog } from '../market/vehicles/catalog';
import { modelUrl, loadModel, disposeModel } from '../market/vehicles/showroom';
import '../market/vehicles/garage.css';
const options = catalog.filter((item) => !('length' in item) || modelUrl(item));
export default function Garage({
  onClose,
  vehicle,
  choose,
}: {
  onClose: () => void;
  vehicle: Vehicle;
  choose: (v: Vehicle) => void;
}) {
  const [preview, setPreview] = useState<Vehicle>(vehicle);
  const state = useSyncExternalStore(market.subscribe, market.snapshot);
  const item = options.find((entry) => entry.modelKey === preview)!;
  const [loading, setLoading] = useState('');
  const [retry, setRetry] = useState(0);
  const owned = market.canUse(item.vehicleId);
  const price = (entry: (typeof catalog)[number]) => {
    const quote = state.quotes[entry.vehicleId];
    return quote ? formatEther(quote.price) + ' test MON' : entry.reference;
  };
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    close.current?.focus();
    return () => previous?.focus();
  }, []);
  useEffect(() => {
    const container = ref.current!;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#17132b');
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.up.set(0, 0, 1);
    camera.position.set(3.6, preview !== 'rio' ? 5.1 : -4.8, 2.16);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    container.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, preview === 'isuzu' ? 1.21 : 0.79);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = 3;
    controls.maxDistance = 22;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.update();
    carLighting(scene);
    let disposed = false;
    let imported: THREE.Group | undefined;
    const car = 'length' in item ? undefined : buildCar(item.modelKey, () => {
      if (!disposed) setLoading(car?.userData.failed ? 'error' : '');
    });
    if (car) scene.add(car);
    if ('length' in item) {
      loadModel(item)
        .then((model) => {
          if (disposed) {
            disposeModel(model);
            return;
          }
          imported = model;
          scene.add(model);
          setLoading('');
        })
        .catch(() => {
          if (!disposed) setLoading('error');
        });
    }
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(8, 64),
      new THREE.MeshStandardMaterial({ color: 0x312b48, roughness: 0.8 }),
    );
    ground.position.z = -0.01;
    scene.add(ground);
    const resize = new ResizeObserver(() => {
      const { width, height } = container.getBoundingClientRect();
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.position
        .sub(controls.target)
        .setLength(
          Math.max(6.3, 7.4 / camera.aspect) * (preview === 'isuzu' ? 1.45 : 1),
        )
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
      disposed = true;
      if (car) disposeCar(car);
      if (imported) disposeModel(imported);
      scene.environment?.dispose();
      ground.geometry.dispose();
      ground.material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [preview, item, retry]);
  return (
    <div
      className="garage vehicle-market"
      lang="tr"
      role="dialog"
      aria-modal="true"
      aria-labelledby="garage-title"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
        if (e.key === 'Tab') {
          const buttons = Array.from(
            e.currentTarget.querySelectorAll<HTMLElement>(
              'button:enabled,a[href]',
            ),
          );
          const next =
            (buttons.indexOf(document.activeElement as HTMLElement) +
              (e.shiftKey ? -1 : 1) +
              buttons.length) %
            buttons.length;
          e.preventDefault();
          buttons[next].focus();
        }
      }}
      onKeyUp={(e) => e.stopPropagation()}
    >
      <div className="vm-stage">
        <div ref={ref} className="garage-canvas" />
        <div className="vm-info">
          <span>GARAJ / 0{options.indexOf(item) + 1}</span>
          <h2 id="garage-title">{item.name}</h2>
          {!('length' in item) || 'plate' in item ? (
            <div className="plate">
              <b>TR</b>
              {vehicles[item.modelKey].plate}
            </div>
          ) : (
            <span>{item.detail}</span>
          )}
        </div>
        <p className="vm-hint">
          {loading === 'loading'
            ? 'Model yükleniyor…'
            : loading === 'error'
              ? 'Model yüklenemedi'
              : 'Döndürmek için sürükle · Yaklaşmak için kaydır'}
        </p>
      </div>
      <section className="vm-shop" aria-label="Araç mağazası">
        <header>
          ARAÇLAR <small>MONAD TESTNET</small>
        </header>
        <div className="vm-list">
          {options.map((entry) => (
            <button
              key={entry.modelKey}
              aria-pressed={preview === entry.modelKey}
              onClick={() => {
                if (entry === item) return;
                setLoading('length' in entry || entry.modelKey === 'corolla' ? 'loading' : '');
                setPreview(entry.modelKey);
              }}
            >
              <span>
                <i style={{ background: entry.color }} />
                {entry.name}
              </span>
              <small>
                {'detail' in entry
                  ? entry.detail
                  : vehicles[entry.modelKey].name}
              </small>
              <strong>{price(entry)}</strong>
              <small>
                {entry.access === 'free'
                  ? 'ÜCRETSİZ'
                  : market.canUse(entry.vehicleId)
                    ? 'SAHİPSİN'
                    : 'KİLİTLİ'}
                {vehicle === entry.modelKey ? ' · SEÇİLİ' : ''}
              </small>
            </button>
          ))}
        </div>
        {item.access === 'contract' && (
          <>
            <div className="vm-wallet">
              <b>
                {state.account
                  ? state.account.slice(0, 6) + '…' + state.account.slice(-4)
                  : 'Cüzdan bağlı değil'}
              </b>
              {configured && (
                <button
                  disabled={state.busy}
                  onClick={() => {
                    close.current?.focus();
                    void market.connect(injected());
                  }}
                >
                  {state.account ? 'Yenile' : 'Cüzdan bağla'}
                </button>
              )}
            </div>
            <div role="status">
              {state.message}{' '}
              {state.hash && (
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={'https://testnet.monadscan.com/tx/' + state.hash}
                >
                  İşlem {state.hash.slice(0, 10)}… ↗
                </a>
              )}
            </div>
          </>
        )}
        {'source' in item && (
          <div role="status">
            <a href={item.source} target="_blank" rel="noreferrer">
              {item.author} · Sketchfab
            </a>{' '}
            ·{' '}
            {item.modelKey === 'isuzu' ? (
              'Standard'
            ) : item.modelKey === 'corolla' ? (
              <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
                CC BY-SA 4.0
              </a>
            ) : item.modelKey === 'beetle' ? (
              <a
                href="https://creativecommons.org/licenses/by-nc-sa/4.0/"
                target="_blank"
                rel="noreferrer"
              >
                CC BY-NC-SA 4.0
              </a>
            ) : (
              <a
                href="https://creativecommons.org/licenses/by/4.0/"
                target="_blank"
                rel="noreferrer"
              >
                CC BY 4.0
              </a>
            )}{' '}
            · Optimize edildi
          </div>
        )}
        {loading === 'error' ? (
          <button
            onClick={() => {
              setLoading('loading');
              setRetry((x) => x + 1);
            }}
          >
            Tekrar dene
          </button>
        ) : owned ? (
          <button
            className="vm-action"
            disabled={preview === vehicle || !!loading}
            onClick={() => {
              if (market.select(item.vehicleId, () => choose('rio'))) {
                close.current?.focus();
                choose(item.modelKey);
              }
            }}
          >
            {preview === vehicle ? 'SEÇİLİ' : 'ARACI SEÇ'}
          </button>
        ) : (
          <button
            className="vm-action"
            disabled={!!loading || state.busy || !configured || !state.account}
            onClick={() => {
              close.current?.focus();
              void market.buy(item.vehicleId);
            }}
          >
            {state.busy
              ? 'BEKLENİYOR…'
              : state.pending
                ? 'İŞLEMİ KONTROL ET'
                : 'MON İLE SATIN AL · ' + price(item)}
          </button>
        )}
      </section>
      <button ref={close} className="back-btn garage-close" onClick={onClose}>
        Garajı kapat ✕
      </button>
    </div>
  );
}
