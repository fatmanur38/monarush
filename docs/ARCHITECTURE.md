# Bağlantı sözleşmesi

## Mevcut parçalar

- src/App.tsx ve src/components/City.tsx sahne girişleri. src/lib/BikeController.ts, drivePhysics.ts, chaseCamera.ts ve roads.ts sürüşü yönetir. Yeni bir render döngüsü başlatma. Kayseri sahnesini kaldırma.
- src/components/Multiplayer.tsx, PeerMarkers.tsx, src/lib/multiplayer.ts ve remoteCars.ts mevcut oyuncu bağlantısı ve çizimi için kullanılır. RoomClient bağlantısını tekrar kullan.
- server/index.mjs ve server/rooms.mjs aynı sunucuda HTTP ve /multiplayer WebSocket sunar. Vite mevcut dev entegrasyonunu korur. Odalar bellekte ve tek süreçtedir. Çoklu sunucuya geçme.
- Oda sınırları server/limits.mjs içindedir: serbest sürüş ve hızlı yarış 10, Monad Testnet 4 (kontrat sınırı). Sunucu ve arayüz aynı dosyayı kullanır.

## İlk 20 dakikada sabitlenecek arayüz

Önerilen yeni kodu src/race/, server/race.mjs, contracts/ ve tests/race*.test.mjs altında tut. WebSocket JSON mesajları version=1, roundId, type ve eventId taşır. Eski welcome/joined/state/left akışını bozma. Yeni olaylar race: öneki kullanır. Sunucu göndereni soketten belirler.

`state.t`, konumun gönderenin saatine göre çizildiği andır (ms, isteğe bağlı). Alıcı hızı varış zamanından değil bu alandan hesaplar; ağ dalgalanması diğer araçları titretmez. Alanı göndermeyen eski sayfalar varış zamanıyla çalışmaya devam eder.

| Yön | Olay | Veri |
|---|---|---|
| İstemci → sunucu | race:ready | ready, trackId |
| Sunucu → oda | race:lobby | players, phase, trackId, deadline |
| Sunucu → oda | race:layout | roundId, trackHash, placements, balances, mode, txHash |
| Sunucu → oda | race:start | startsAtMs, serverNowMs |
| İstemci → sunucu | race:pickup / race:use | boxId veya itemId, eventId |
| Sunucu → oda | race:effect | actorId, targetId, effect, endsAtMs |
| Sunucu → oda | race:progress | playerId, nextGate, elapsedMs |
| Sunucu → oda | race:finish | standings, roundId |

Oda durumları lobby → commit → reveal → resolving → countdown → racing → finished. Geçişleri sunucu yönetir. Zincir verisini oyuncunun beyanından alma. İstemci aynı kontrat sonucunu okuyup uyuşmazlıkta başlangıcı durdurabilmeli. Pist tanımı sabit sürümlü JSON olarak yüklenir. Sunucunun 2048 baytlık mesaj sınırını koru, geometriyi soketten gönderme. Konum verisi lng/lat, fizik mesafesi metre. Yerel pist koordinat sistemini tek yerde tanımla.

Sunucu temizlenmiş konumlar arasındaki hareketi ve sıradaki kapının doğru yönde geçilmesini kontrol eder. İmkânsız hız, tekrarlı olay, yanlış tur, uzak kutu ve dolu envanter reddedilir. Bu yaklaşım tam hile önleme sağlamaz. Bağlantısı kesilen yarışmacı DNF olur. Kalanlar devam eder. Lobiye dönerken süreleri, dinleyicileri ve efektleri temizle.
