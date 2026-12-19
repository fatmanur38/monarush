import { useState } from 'react';
import Globe from './components/Globe';
import City from './components/City';
import Garage from './components/Garage';
import type { Destination } from './cities';
import './App.css';

export default function App() {
  const [dest, setDest] = useState<Destination | null>(null);
  const [garage, setGarage] = useState(false);

  return <>
    {dest ? <City dest={dest} onBack={() => setDest(null)} onSelect={setDest} paused={garage} /> : <Globe onSelect={setDest} />}
    <button className="garage-btn back-btn" onClick={() => setGarage(true)}>Garaj · 06 DHF 54</button>
    {garage && <Garage onClose={() => setGarage(false)} />}
  </>;
}
