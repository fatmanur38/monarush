import { useEffect, useRef, useState, type FormEvent } from 'react';
import { KAYSERI_ROUTES, type Destination } from '../cities';
import { searchPlaces } from '../lib/places';

export default function LocationSearch({ onSelect }: { onSelect: (dest: Destination) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Destination[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2 || busy) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); setMessage(''); setResults([]);
    try {
      const found = await searchPlaces(query, AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]));
      if (controller.signal.aborted) return;
      setResults(found);
      if (!found.length) setMessage('Sonuç bulunamadı. İlçe/şehir ekleyerek tekrar dene veya koordinat gir.');
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error && error.name === 'Error' ? error.message : 'Aramaya ulaşılamadı. Tekrar dene veya koordinat gir.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return <section className="location-search" aria-label="Konuma git" onKeyDown={e => e.stopPropagation()} onKeyUp={e => e.stopPropagation()}>
    <h3>Nereye gidelim?</h3>
    <p>Şehir, sokak, mekan veya enlem, boylam yaz.</p>
    <form onSubmit={submit}>
      <input aria-label="Konum veya koordinat" placeholder="Örn. Sivas Bulvarı, Kayseri" value={query} maxLength={200} onChange={e => { request.current?.abort(); setBusy(false); setQuery(e.target.value); setResults([]); setMessage(''); }} />
      <button disabled={busy || query.trim().length < 2}>{busy ? 'Aranıyor…' : 'Ara'}</button>
    </form>
    <div aria-live="polite">{message && <p className="search-message">{message}</p>}</div>
    {results.length > 0 && <ul className="search-results">{results.map((place,i) => <li key={`${place.center}-${i}`}><button onClick={() => { onSelect(place); setResults([]); }}><span>{place.name}</span><strong>Buradan sür →</strong></button></li>)}</ul>}
    <h4>Kayseri’de sür</h4>
    <div className="quick-places kayseri-places">
      {KAYSERI_ROUTES.map(place => (
        <button key={place.name} onClick={() => onSelect({ ...place })}>{place.name}</button>
      ))}
    </div>
    <div className="quick-places">
      <button onClick={() => onSelect({name:'Kızılay, Ankara',center:[32.8543,39.9208]})}>Ankara · Kızılay</button>
      <button onClick={() => onSelect({name:'Bağdat Caddesi, İstanbul',center:[29.08369,40.958876]})}>İstanbul · Bağdat Cd.</button>
    </div>
    <small>Seçtiğin konuma taşınır, yol verisi yüklendiğinde yakındaki yola yerleşirsin. <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a> · Photon</small>
  </section>;
}
