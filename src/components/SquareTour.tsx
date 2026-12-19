import { useEffect, useState } from 'react';
import type { Map } from 'maplibre-gl';
import { MX, MY } from '../lib/district';

// View targets are expressed in the same local metre frame as the buildings.
const views = [
  { title: 'Cumhuriyet Meydanı', x: -1047, y: -329, bearing: 157, pitch: 48, zoom: 18.8 },
  { title: 'Kayseri Kalesi', x: -996, y: -379, bearing: -157, pitch: 54, zoom: 19.1 },
  { title: 'Saat Kulesi ve Anıt', x: -1033, y: -312, bearing: 136, pitch: 48, zoom: 19.95 },
  { title: 'Bürüngüz Camii ve tramvay', x: -1100, y: -386, bearing: -159, pitch: 43, zoom: 18.78 },
  { title: 'Sahabiye Medresesi', x: -1140, y: -178, bearing: 17, pitch: 48, zoom: 19.6 },
  { title: 'Yeraltı Çarşısı', x: -1097, y: -292, bearing: 164, pitch: 59, zoom: 20.33 },
];

export default function SquareTour({ map, onClose }: { map: Map; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const view = views[index];
  const prev = () => setIndex((i) => (i + views.length - 1) % views.length);
  const next = () => setIndex((i) => (i + 1) % views.length);
  useEffect(() => {
    function show() {
      const { clientWidth: w, clientHeight: h } = map.getCanvas();
      map.easeTo({
        center: [35.5 + view.x / MX, 38.725 + view.y / MY],
        bearing: view.bearing,
        pitch: view.pitch,
        zoom: view.zoom + Math.log2(Math.min(h / 800, Math.max(w / 960, h / 1170))),
        duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 750,
      });
    }
    show();
    const sub = map.on('resize', show);
    return () => {
      sub.unsubscribe();
      map.stop();
    };
  }, [map, view]);
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft') prev();
      if (event.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [onClose]);
  return (
    <nav className="square-tour" aria-label="Meydan turu">
      <button className="back-btn" onClick={prev} aria-label="Önceki manzara">
        ←
      </button>
      <span aria-live="polite">
        {view.title}
        <small>
          {index + 1} / {views.length}
        </small>
      </span>
      <button className="back-btn" onClick={next} aria-label="Sonraki manzara">
        →
      </button>
      <button className="back-btn" onClick={onClose}>
        Sürüşe dön
      </button>
    </nav>
  );
}
