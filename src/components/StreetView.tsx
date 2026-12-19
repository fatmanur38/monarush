import { useEffect, useRef } from 'react';
import { inKayseri } from '../cities';
import type { BikeState } from '../lib/BikeController';

function panorama(lat: number, lng: number, heading: number) {
  const params = new URLSearchParams({
    api: '1',
    map_action: 'pano',
    viewpoint: `${lat.toFixed(6)},${lng.toFixed(6)}`,
    heading: String((Math.round(heading * 180 / Math.PI) % 360 + 360) % 360),
    pitch: '0',
  });
  return `https://www.google.com/maps/@?${params}`;
}

interface Props {
  position: Pick<BikeState, 'lat' | 'lng' | 'heading'>;
  onClose: () => void;
}

export default function StreetView({ position: { lat, lng, heading }, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog className="street-view" ref={dialog} onClose={onClose} aria-labelledby="street-title">
      <h2 id="street-title">Street View</h2>
      <p>Google Haritalar yeni sekmede açılır. Her sokakta panorama bulunmayabilir.</p>
      <a href={panorama(lat, lng, heading)} target="_blank" rel="noreferrer">Aracın konumunu aç ↗</a>
      {inKayseri([lng, lat]) && <>
        <h3>Kayseri panoramaları</h3>
        <a href={panorama(38.724268, 35.486172, 85 * Math.PI / 180)} target="_blank" rel="noreferrer">İstasyon Caddesi ↗</a>
        <a href={panorama(38.72282, 35.48726, 85 * Math.PI / 180)} target="_blank" rel="noreferrer">Cumhuriyet Meydanı ↗</a>
      </>}
      <form method="dialog"><button className="back-btn">Sürüşe dön</button></form>
    </dialog>
  );
}
