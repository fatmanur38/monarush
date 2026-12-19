import { useState } from 'react';
import { checkRoom } from './lib/checkRoom';

export function StartupCheck({ graphics }: { graphics:boolean }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  async function run() {
    setBusy(true);
    setResult('İki bağlantı kuruluyor…');
    try {
      await checkRoom();
      setResult('Oda açıldı. İki oyuncu birbirinin hareketini aldı. Test bağlantıları kapatıldı.');
    } catch (error) {
      setResult(error instanceof Error ? error.message : 'Sunucuya bağlanılamadı.');
    } finally { setBusy(false); }
  }
  return <main className="startupCheck" lang="tr">
    <section>
      <strong>MONARUSH</strong>
      <h1>{graphics ? 'Bağlantı kontrolü' : '3D görüntü başlatılamadı'}</h1>
      {!graphics && <p>Tarayıcı WebGL 2’yi açamadı. Grafik hızlandırmayı etkinleştirip tarayıcıyı yeniden başlat veya WebGL 2 destekleyen başka bir cihaz kullan.</p>}
      <p>Oda bağlantısını iki oyuncuyla sınayabilirsin. Bu test geçici bir oda açar ve cüzdan kullanmaz.</p>
      <button disabled={busy} onClick={run}>Oda bağlantısını test et</button>
      <p role="status">{result}</p>
      <a href="/"> {graphics ? 'Oyuna dön' : 'Oyunu yeniden dene'} </a>
    </section>
  </main>;
}
