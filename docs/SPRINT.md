# İki kişi · 300 dakika

Kaynak dalda Kayseri, serbest sürüş ve iki kişilik oda zaten var. Mevcut durumu açıp iki tarayıcıda doğrulayın. Takımın başlangıç sözleşmesi trackId, gateId, slotId, roundId, enerji ve olay adlarıdır. Aynı anda iki ana uygulama işi yeterli. Her yazan agent ayrı dal ve worktree kullanır. İlk entegrasyona kadar kırıcı arayüz değişikliği yapmayın.

| Süre | Kişi A · istemci | Kişi B · sunucu ve zincir |
|---|---|---|
| 0–20 dk | Kayseri pistini ve kapıları seç, iki sekmede sürüşü kaydet | Odaları ve testleri çalıştır, testnet/RPC/cüzdanları dene, örnek layout verisini A ile sabitle |
| 20–85 | Codex 1 ile sahneye kapı, tuzak ve kutu çiz, HUD ve seçim ekranı bağla | Codex 2 ile yerleşim ve kontrat testlerini yaz. B aynı anda server/race.mjs üzerinde oda geçişlerini kurar |
| 85–145 | İlk görünür yarışı tamamla, F ve Shift etkileşimlerini ekle | Oda sınırı, kutu hakemliği ve finişi tamamla. Kontratı testnet'e çıkar ve adresi paylaş |
| 145–205 | Codex 3 ile istemciyi gerçek olaylara bağla. Codex 1 yazmayı bırakır | Commit, reveal, resolve akışını ve makbuz kontrolünü bağla. Codex 2 değişikliklerini birleştir |
| 205–245 | İki ve dört istemci testi, görsel hatalar | Süre aşımı, sahte olay ve rövanş testleri. Testnet kanıtını kaydet |
| 245–270 | Gerekirse Codex 4 ile tek bir engelleyici hatayı gider | Claude ile yalnızca farkları ve kanıtları incele. Build ve üretim kontrolü |
| 270–300 | Videoyu çek, oynat ve ses/metin kontrolü yap | README ve bağlantıları kontrol et. Teslim alanlarını birlikte doğrula |

## Görev başlangıç mesajları

- Codex 1 · feat/race-view — AGENTS.md ve docs/GAME.md oku. src/race/view ve ilgili stil dosyalarında serbest sürüşü bozmadan pist, tuzak, kutu ve HUD oluştur. Örnek veriyi parametre olarak al. Ağ ve kontrat dosyalarını değiştirme.
- Codex 2 · feat/chaos — docs/CHAOS.md uygula. contracts/ ve tests/chaos* altında çözümleyici ve testleri yaz. Sınır 4. ABI ve ortak örnek çıktıyı bildir. Sunucuyu değiştirme.
- Codex 3 · feat/integration — İlk iki dal birleşince src/App.tsx, src/components/City.tsx, src/components/Multiplayer.tsx ve src/lib/multiplayer.ts üzerinden gerçek oda akışını bağla. Açık bir yerel/testnet durumu göster. Test çıktısı bırak.
- Codex 4 · fix/demo — Sadece yeniden üretilebilen tek engelleyici hataya bak. İzin verilen dosyaları görev başlangıcında belirle. Başka agent ile aynı dosyayı düzenleme. Önce başarısız test, sonra düzeltme ve tekrar test.
- Claude · salt okunur — Başta örnek veriyi ve eşitlik kuralını incele. Sonda diff ve test sonuçlarında tutarsızlıkları önem sırasına göre bildir. Kod yazma.

B, server/ ve ağ adaptörünün sahibidir. A, kilit dosyası ve paket değişikliklerini tek elden birleştirir. Her devirde dal, SHA, örnek girdi/çıktı, test durumu ve tek açık engeli aktarın. Ortak hesap limitlerini önceden varsaymayın. Bağımsız görev bitince agent'ı durdurun.

145. dakikada iki kişi yarışamıyorsa rota editörünü ve dördüncü oyuncuyu erteleyin. 205. dakikada entegrasyon eksikse tek Kayseri pisti, iki oyuncu, mayın ve kutu ile akışı tamamlayın. 245. dakikadan sonra yeni özellik almayın. Gerçek testnet çalışmadıysa eksikliği açıkça belirtin.
