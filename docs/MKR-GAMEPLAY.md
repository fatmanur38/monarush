# Blind Garage ve yarış ekipmanları

Her turda sürücü 200 MKR ile başlar. BALANCED ilk seçimdir ve 200 MKR harcar. Sıfırla tüm yükseltmeleri ve ekipmanları kaldırır, zorunlu Mayın ile 5 ve 10 numaralı konumları bırakır. Kalan 175 MKR olur. Hazır paketler konumları korur. Harcanmayan bütçe bir sonraki tura aktarılmaz. Yarış enerjisi ayrı tutulur.

| Paket | Motor | Turbo | Lastik | Zırh | Bomba | Nitro | Kalkan | Sabotaj | MKR |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| SPEEDSTER | 2 | 2 | 0 | 0 | 0 | 0 | 0 | Buz | 200 |
| SABOTEUR | 0 | 1 | 0 | 0 | 2 | 1 | 1 | Bariyer | 195 |
| DEFENDER | 0 | 1 | 1 | 1 | 0 | 0 | 2 | Bariyer | 200 |
| BALANCED | 1 | 1 | 0 | 0 | 1 | 2 | 0 | Mayın | 200 |

## Oturum ve yetki

- `planFor` aynı sabotajı hem üst seviyeye hem `plan.strategy` içine yazar. Sıra `engine, turbo, tires, armor, bombs, nitros, shields, trapType, primarySlot, fallbackSlot`. Tam sayılar, adet sınırları, iki farklı 3–14 konumu ve toplam bütçe doğrulanır. İstemcinin formu rakiplere yayınlanmaz.
- `networkSession` yalnızca doğrulanan yarış yerleşimindeki `layout.strategies[id]` değerini kullanır. Yerleşimde strateji yoksa veya geçersizse standart sürüş devam eder. Eski sunucuda geri sayım sırasında MKR onayı olmadığı bildirilir. Testnet için cüzdan ve zincir doğrulaması mevcut ağ katmanının sorumluluğundadır.
- Motor seviyesi başına azami hız %8, turbo seviyesi başına gaz ivmesi %12 artar. Lastikler kaymanın sönüm katsayısını %15 artırır. Değerler sürücünün hareket nesnesine bağlıdır. Kişisel finiş ve oturum kapanışı bunları temizler. Zırh için sunucunun gönderdiği bitiş zamanı aynen kullanılır.
- Başlangıç stokları doğrulanmış stratejiden alınır. Sonraki `race:inventory.stock` güncellemelerinde yalnızca sürücünün kendi geçerli tam stok kaydı kullanılır. Tuşa basmak stok düşürmez. Eski envanter paketleri kutuyu ve enerjiyi güncellemeye devam eder.

| Tuş | race:use itemId | Sunucu davranışı |
| --- | --- | --- |
| F | Kutudaki itemId | Mevcut kutu eşyasını kullanır |
| 1 | loadout:bomb | Satın alınan bombayı kullanır |
| 2 | loadout:shield | Satın alınan kalkanı kullanır |
| Shift | nitro | Önce stok, tükenince 15 enerji kullanır |

## Codex 2 ile entegrasyon

`feat/mkr-contracts` dalındaki V2 sunucusu, protokol, ağ, tur ve kontrat değişiklikleri birlikte dağıtılmalı. Eski tur özeti yalnızca sabotajı bağlar. V2 özeti on strateji alanını da bağlar. Sunucu satın alma sınırlarını, bütçeyi ve konumları bağımsız doğrular. `layout.balances` enerji, `layout.mkrBalances` harcanmamış MKR içindir. Sabotajın 25/20/30 MKR fiyatları önceki 10/15/20 enerji değerlerinden ayrıdır.

**Hız sınırı açık noktası.** 500 km/sa tabandan motor seviyeleri 540 ve 580 km/sa üretir. V2 sunucusunun 1defb92 sürümünde `server/race.mjs` seviye başına 3 m/s ekliyor. `server/rooms.mjs` 150 m/s üzerinde pozisyon kabul etmiyor. İki sınır ve mesafe kontrolü, yalnızca sunucunun doğruladığı seviyeye göre 500 × (1 + 0,08 × seviye) / 3,6 m/s ile uyumlu hale getirilmeli. İstemci hız beyanına göre limit yükseltilmemeli.

## Kontrol

Node sürümünü .nvmrc ile seçin. Kök dizinde `npm ci` ve `npm --prefix contracts ci` çalıştırın. Hedefli testler için `node --experimental-strip-types --test tests/mkr-gameplay*.test.mjs` kullanın. Tam kontrol için `npm test`, `npm run lint`, `npm run build` ve `npm start` çalıştırın.

İki ayrı tarayıcıda farklı paketleri kilitleyin. Rakibin seçimleri kilit öncesi görünmemeli. V2 sunucusunda 1, 2 ve Shift sonrası stokları, F sonrası kutuyu kontrol edin. Rövanşta iki oyuncu da yeniden BALANCED ile başlamalıdır.

### Entegrasyon denemesi

`da6b65b` ve `feat/mkr-contracts@1defb92` kaynakları geçici bir dizinde birlikte derlendi. İki Chromium oturumunda Hızlı yarış modunda SABOTEUR ve SPEEDSTER ile yarışıldı. Kilit öncesi strateji gönderilmedi. Geri sayımda W ile hız sıfır kaldı. SABOTEUR için kalkan, bomba ve Shift sonrası stok 2 bomba, 1 kalkan, 1 nitrodan 1 bomba, 0 kalkan, 0 nitroya indi. Enerji 80 kaldı. Kutu ve F kullanımı, iki sürücünün altı kapıyı geçişi, finiş ve rövanşta BALANCED sıfırlaması doğrulandı. Bu kontrol canlı Monad Testnet işlemi içermiyor.
