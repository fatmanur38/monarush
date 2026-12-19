import { availableVehicle } from './market/vehicles/showroom';
import { freeModel } from './market/vehicles/catalog';
import { vehicles, type Vehicle } from './lib/car';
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
  const [menu, setMenu] = useState(
    !new URLSearchParams(location.search).has('room'),
  );
  const [garage, setGarage] = useState(false);
  const [map, setMap] = useState<Map | null>(null);
  const [room] = useState(() => {
    const client = new RoomClient();
    const saved = availableVehicle(localStorage.getItem('monarush.vehicle'));
    if (freeModel(saved)) client.selectVehicle(saved);
    return client;
  });
  const choose = (vehicle: Vehicle) => {
    room.selectVehicle(vehicle);
    localStorage.setItem('monarush.vehicle', vehicle);
  };
  const [vehicle, setVehicle] = useState(room.getVehicle);

  const [roomMenu, setRoomMenu] = useState(false);
  useEffect(() => () => room.leave(), [room]);

  return (
    <>
      {dest ? (
        <City
          vehicle={vehicle}
          garage={() => setGarage(true)}
          menu={menu}
          setMenu={setMenu}
          dest={dest}
          onBack={() => setDest(null)}
          onSelect={setDest}
          paused={garage || roomMenu}
          onMapReady={setMap}
          room={room}
        />
      ) : (
        <Globe onSelect={setDest} onMapReady={setMap} />
      )}
      <div hidden={menu}>
        <MapControls map={map} driving={!!dest} />
      </div>
      {!menu && (
        <>
          <Multiplayer
            client={room}
            onSelect={setDest}
            onOpenChange={setRoomMenu}
          />
          <button
            className="garage-btn back-btn"
            onClick={() => setGarage(true)}
          >
            Garaj · {vehicle === 'rio' || vehicle === 'linea' ? vehicles[vehicle].plate : vehicles[vehicle].name}
          </button>
        </>
      )}
      {garage && (
        <Garage
          vehicle={vehicle}
          choose={(v) => {
            choose(v);
            setVehicle(v);
          }}
          onClose={() => setGarage(false)}
        />
      )}
    </>
  );
}
