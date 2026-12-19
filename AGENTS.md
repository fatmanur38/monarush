# MONARUSH · Every Street Is a Racetrack

Bu rehber hem Codex hem Claude içindir. İki geliştirici, beş saat, video ile gösterilecek tek bir çalışan yarış. Önce git status --short --branch ve git log -5 --oneline çalıştır. Görev alanını [SPRINT](docs/SPRINT.md) üzerinden belirle. Canlı dosyalar bu metinden farklıysa gerçek davranışı test et. Planlanan özellikleri yapılmış gibi sunma.

## Ürün

Bir oyuncu Kayseri’de rotasını belirler, arkadaşını oda koduyla çağırır. Herkes gizlice bir tuzak ve yedek yer seçer. Geçişi kapatan seçimler alternatifleriyle değerlendirilir. Başlangıçta nerede tuzak olduğunu görmek, viraja girerken kendi mayınına yakalanmak ve kutudan çıkan kalkanla son anda kurtulmak oyunun ana anlarıdır. Hedef kitle arkadaş grupları. Seyirci ya da canlı jüri gerekmiyor.

1. [Oyun ve arayüz](docs/GAME.md)
2. [Mevcut mimari ve mesajlar](docs/ARCHITECTURE.md)
3. [Chaos Engine ve Monad](docs/CHAOS.md)
4. [Zaman, sorumluluklar ve agent görevleri](docs/SPRINT.md)
5. [Test ve video teslimi](docs/TESTING.md)

## Kaynağı koru

Başlangıç kaynağı fatmanur38/monad, feat/kayseri-3d-uydu, incelenen commit f3083802945b7dc88e609c0ca0cdb9b24333fe02. Hedef fatmanur38/monarush main. Kaynağa push yapma. Orijinal OpenWorld, Kayseri, harita ve görsel katkılarının geçmişini koru. Yayından önce kod ve harita/görsel kullanım izinlerini kontrol et. Yeni depoyu başlangıçta private tut.

- Mevcut React, Vite, TypeScript, MapLibre, Three.js ve ws yapısını genişlet. npm ve package-lock.json kullan. Yeni oyun motoru, monorepo, veritabanı veya Colyseus geçişi planlama.
- .nvmrc ile Node seç. npm ci, npm test, npm run dev. Teslimden önce npm run lint, npm run build ve npm start. Üretimde /health ve /multiplayer kontrolü yap. Dev ve üretim testlerini ayrı yürüt.
- Serbest 3D direksiyon, drift, takip kamerası, gerçek yol sınırları, diğer araçlar ve Kayseri görünümü korunur. Yarış mantığını serbest gezi modundan ayır.
- Oyuncu pozisyonları ve oda davetleri zincire yazılmaz. Seed, özel anahtar, servis tokenı ve yerel .env commit edilmez. VITE_ değişkenleri herkese açıktır.
- Sadece görevindeki dosyaları stage et. Başka agent işini geri alma. Her bağımsız değişiklikte test ve atomik commit yap. Force push yok. Görev sonunda commit, test çıktısı, test edilemeyenler ve sonraki bağımlılığı bildir.
- İlk teslimde AI rota üretimi, dünya çapında otomatik pist, NFT, ücretli güçler, uzun kampanya, optimum ghost ve zincirde tam fizik yok. Önce iki tarayıcıda bir yarışı bitir.
