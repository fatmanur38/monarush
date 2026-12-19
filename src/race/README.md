# Yarış görünümü

`feat/race-view` üzerinde `App` menü görünürlüğünü, `City` mevcut sürüş denetleyicisini ve haritayı yönetir. `Scene.onMove` yalnızca yarış süresince aracın fizik adımından sonra çağrılır. Çıkışta abonelik ve `sivas` katmanı kaldırılır. `RoomClient` araç konumlarını iletmeye devam eder.

## Yerel deneme

İki görünür pencereyi aynı tarayıcı profilinde aynı kökenle aç. Oda oluştur, ikinci pencerede kodla katıl. İki oyuncu da Yarışa hazırlan ve ardından Seçimleri kilitle düğmesine basar. Tek kişilik yarış oda gerektirmez. Arka planda kalan sekmelerde tarayıcı fizik döngüsünü yavaşlatabilir.

## Ortak pist

[server/track.json](../../server/track.json) tek pist kaynağıdır. Kaynak, projedeki [OpenStreetMap](https://www.openstreetmap.org/copyright) verisidir (ODbL 1.0). `track.ts` sunucunun metre cinsinden izdüşümünü tersine çevirir. Pozitif yanal mesafe sürüş yönüne göre soldadır.

- Kapı 1 başlangıç, kapılar 2–5 kontrol noktaları, kapı 6 finiştir. `next` sıfır tabanlı hedef indeksidir. İlk hedef 1, bitmiş durum 6 olur.
- Yuva kimliği `3 * (gateId - 1) + area` ile hesaplanır. Alanlar 0 sağ, 1 orta, 2 soldur. Başlangıç ve finişte tuzak yoktur.
- `{trapType: 1, primarySlot: 5, fallbackSlot: 10}` ikinci kapının solunu ve dördüncü kapının ortasını seçer. Türler 1 mayın, 2 buz, 3 bariyerdir.
- Kutular sıfır tabanlı dizinle tanımlanır. Yerel prova ilk kutuda kalkan, ikincide bomba, üçüncüde ücretsiz nitro verir.
- Tek oyuncu başlangıç merkezinden çıkar. İki sekmeli provada araçların üst üste binmesini önlemek için başlangıç çizgisinde merkezden iki yana 1,15 m kaydırılır.

## Entegrasyon

`Menu` bileşeninin `connect` özelliğine [Connect](adapter.ts) uygulaması verilebilir. Varsayılan `localAdapter` aynı tarayıcı profilinde BroadcastChannel kullanır ve tek rakip gösterir. Yerel seçim ve sonuçlar güvenilir yarış kanıtı değildir.

- `prepare` kilit durumunu ve sayısal planı alır. Ağ adaptöründe doğrulanmış `race:layout` ile `race:start` birlikte hazır olunca `start` çağrılmalı. `deadline` ve `startsAtMs` istemci saatine çevrilmiş Unix milisaniyesidir. `spawn` için `gates[0]` kullanılır.
- `session.move` fizik adımını, `session.read` HUD ilerlemesini, `session.kit` ekipman ve görünür etkileri yönetir. Ağ adaptörü sıralamayı, ilerlemeyi ve finişi sunucu olaylarından okumalı. `finish` milisaniye cinsinden yarış süresidir ve yarış bitene kadar sıfırdır. `close` abonelikleri kaldırır.
- WebSocket yarış mesajları, zincir doğrulaması ve dört oyunculu sonuç ekranı bu dalın kapsamı dışındadır. Gezi modundaki RoomClient bağımsız çalışır.
