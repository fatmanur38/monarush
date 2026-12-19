import { useEffect, useState } from 'react';
import Globe from './components/Globe';
import City from './components/City';
import Garage from './components/Garage';
import MapControls from './components/MapControls';
import Multiplayer from './components/Multiplayer';
import { RoomClient } from './lib/multiplayer';
import type { Map } from 'maplibre-gl';
import { KAYSERI_ROUTES, type Destination } from './cities';
import './App.css';

export default function App() {
  const [dest, setDest] = useState<Destination | null>(KAYSERI_ROUTES[0]);
  const [menu, setMenu] = useState(!new URLSearchParams(location.search).has('room'));
  const [garage, setGarage] = useState(false);
  const [map, setMap] = useState<Map | null>(null);
  const [room] = useState(() => new RoomClient());
  const [roomMenu, setRoomMenu] = useState(false);
  useEffect(() => () => room.leave(), [room]);

  return <>
    {dest
      ? <City menu={menu} setMenu={setMenu} dest={dest} onBack={() => setDest(null)} onSelect={setDest} paused={garage || roomMenu} onMapReady={setMap} room={room} />
      : <Globe onSelect={setDest} onMapReady={setMap} />}
    <div hidden={menu}><MapControls map={map} driving={!!dest} /></div>
    {!menu && <>
    <Multiplayer client={room} onSelect={setDest} onOpenChange={setRoomMenu} />
    <button className="garage-btn back-btn" onClick={() => setGarage(true)}>Garaj · 06 DHF 54</button>
    {garage && <Garage onClose={() => setGarage(false)} />}
    </>}
  </>;
}
