import { useState } from 'react';
import Globe from './components/Globe';
import City from './components/City';
import Garage from './components/Garage';
import MapControls from './components/MapControls';
import type { Map } from 'maplibre-gl';
import { KAYSERI_ROUTES, type Destination } from './cities';
import './App.css';

export default function App() {
  const [dest, setDest] = useState<Destination | null>(KAYSERI_ROUTES[0]);
  const [garage, setGarage] = useState(false);
  const [map, setMap] = useState<Map | null>(null);

  return <>
    {dest
      ? <City dest={dest} onBack={() => setDest(null)} onSelect={setDest} paused={garage} onMapReady={setMap} />
      : <Globe onSelect={setDest} onMapReady={setMap} />}
    <MapControls map={map} driving={!!dest} />
    <button className="garage-btn back-btn" onClick={() => setGarage(true)}>Garaj · 06 DHF 54</button>
    {garage && <Garage onClose={() => setGarage(false)} />}
  </>;
}
