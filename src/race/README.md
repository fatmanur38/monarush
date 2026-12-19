# Yarış görünümü

`App` menü görünürlüğünü, `City` mevcut sürüş denetleyicisini ve haritayı yönetir. `Scene.onMove` yalnızca yarış süresince aracın fizik adımından sonra çağrılır. Çıkışta abonelik ve `sivas` katmanı kaldırılır. `RoomClient` araç konumlarını iletmeye devam eder.

## Yarış odaları

[Menü](view/Menu.tsx) tek kişilik provada yerel adaptörü, yarış odasında [Network](network.ts) adaptörünü kullanır. Ağ odalarında iki ila dört ayrı istemci aynı sunucuya bağlanır. Başlatma ve ortam değişkenleri için [kuruluma](../../README.md) bak.

## Ortak pist

[track.json](../../server/track.json) kontratın tanıdığı eski pist özetini ve strateji yuvalarını korur. Yeni fiziksel rota zincir dışında [route.mjs](../../server/route.mjs) ile hesaplanır. İstasyon Caddesi’nden Cumhuriyet Meydanı üzerinden Forum yönüne 250 m. © OpenStreetMap katkıcıları, ODbL.

- Kapı 1 başlangıç, kapılar 2–5 kontrol noktaları, kapı 6 finiştir. `next` sıfır tabanlı hedef indeksidir. İlk sunucu onayından sonra hedef 1, bitmiş durum 6 olur.
- Yuva kimliği `3 * (gateId - 1) + area` ile hesaplanır. Alanlar 0 sağ, 1 orta, 2 soldur. Başlangıç ve finişte tuzak yoktur.
- `{trapType: 1, primarySlot: 5, fallbackSlot: 10}` ikinci kapının solunu ve dördüncü kapının ortasını seçer. Türler 1 mayın, 2 buz, 3 bariyerdir.
- Kutular sıfır tabanlı dizinle tanımlanır. Tek kişilik prova ilk kutuda kalkan, ikincide bomba, üçüncüde ücretsiz nitro verir.
- Tek oyuncu başlangıç merkezinden çıkar. Ağ odasında araçlar başlangıç çizgisinde 2,3 m aralıkla dizilir.

## Entegrasyon

- [Protokol](../../server/race-protocol.md) için tek bağlantıyı RoomClient yönetir. [round.ts](round.ts) ortak pistten hash hesaplar ve sunucunun yerleşimini denetler. Testnet oturumunda [cüzdan bağlantısı](../../contracts/browser.mjs) kontrat adaptörünü kullanır.
- Doğrulanmış yerleşim ve race:start alındıktan sonra sürüş sahnesi açılır. [networkSession.ts](networkSession.ts) kapı olaylarıyla geçici sıralama gösterir. Nihai sıra race:finish mesajından gelir. Kutular ve enerji sunucu mesajlarıyla değişir.
- [Entegrasyon testi](../../tests/network.test.mjs) gerçek WebSocket bağlantıları kullanır. Commit süresini test sunucusunda hızlandırır.
