# MONARUSH · Monad Testnet lansman kaydı

**19 Aralık 2026** · Üç kontrat dağıtıldı. İki hesapla yarış hazırlığı, Sarı Taksi satın alma ve MAKAROCOIN kiralaması 10143 ağında doğrulandı. Vercel ve Render ayarlarını koordinatör güncelleyecek. İki bilgisayarda MetaMask ile sürüş ve finiş provası bekliyor.

## Dağıtım kanıtları

| Kontrat | Adres | Blok | Gas | Kaynak |
|---|---|---:|---:|---|
| RaceRoomV2 | [`0x86aceBc81880B4Ff0eBe0584943db87FeFd8d324`](https://testnet.monadscan.com/address/0x86aceBc81880B4Ff0eBe0584943db87FeFd8d324) | 89510165 | 2098675 | [exact_match](https://sourcify-api-monad.blockvision.org/v2/verify/83bddb9c-f4bc-4b5f-8d09-30390309a654) |
| VehicleGarage | [`0x9a0f0473027e7852558dde80cba5b2531d183f00`](https://testnet.monadscan.com/address/0x9a0f0473027e7852558dde80cba5b2531d183f00) | 89510232 | 300150 | [exact_match](https://sourcify-api-monad.blockvision.org/v2/verify/6d700a95-692e-4419-84e0-e3eb45485f6e) |
| BillboardMarket | [`0x50733b900801bf09efe41452005f58788d5b6b19`](https://testnet.monadscan.com/address/0x50733b900801bf09efe41452005f58788d5b6b19) | 89510317 | 438423 | [exact_match](https://sourcify-api-monad.blockvision.org/v2/verify/02bee992-f520-402f-8012-32814e6c3f03) |

- RaceRoomV2 [0x4def6968e6da3c80707329886164dfbd6ddf8d7546115178025269830e5e1acc](https://testnet.monadscan.com/tx/0x4def6968e6da3c80707329886164dfbd6ddf8d7546115178025269830e5e1acc)
- VehicleGarage [0x03c5c9b2d53c8736a6349218a55aac1c007c6ab89be6a601846784d47761bb15](https://testnet.monadscan.com/tx/0x03c5c9b2d53c8736a6349218a55aac1c007c6ab89be6a601846784d47761bb15)
- BillboardMarket [0x8369bfc21e7ccad93fbcca729e99dbe77508888b53e0ea14a7af6c73e160f8e2](https://testnet.monadscan.com/tx/0x8369bfc21e7ccad93fbcca729e99dbe77508888b53e0ea14a7af6c73e160f8e2)

RaceRoomV2, 200 MKR bütçesini ve tuzak yerleşimini yönetir. RULES_VERSION 2 ve pist özeti `0x3e2aa6ab4c40dc559cb9c59cda4fab74c6372abe5bc425080da5304edbc9448f` doğrulandı. VehicleGarage araç sahipliğini, BillboardMarket üç panonun bir günlük kiralamalarını yönetir. Araç geliri A'ya (`0xCe04433f1DB60dAB3029d4669cF2cc91332637cF`), reklam geliri C'ye (`0xd0167de7D303116CeBD99cd6B5edc3e38F68976a`) ayrıldı. Çekim yapılmadı.

Kesinleşmiş çalışma kodları yerel derlemeyle eşleşti. [Monad Foundry rehberindeki](https://docs.monad.xyz/guides/verify-smart-contract/foundry) Sourcify doğrulaması üç kaynak için tam eşleşme verdi. Monadscan tarayıcı doğrulaması istediği için sitedeki kaynak rozeti ayrıca teyit edilemedi.

## Testnet işlemleri

[Tur 2 kaydı](../contracts/deployments/round-v2-1797683951795.json) · Altı makbuz başarılı. Süre 37,648 sn, toplam gas 877510, iki onaya ortalama süre 3,594 sn. Zamanlar istemcide gönderim başlangıcından ölçüldü. Her iki aşamada da son işlem zincire girdiğinde 8 saniye kalmıştı.

| İşlem | Monadscan | Blok | Gas | İki onay (ms) |
|---|---|---:|---:|---:|
| createRound A | [0xd0aa66facfc5de2e219e7c0557725f86d579be46b1fa688b75b59aecd0c3a2a4](https://testnet.monadscan.com/tx/0xd0aa66facfc5de2e219e7c0557725f86d579be46b1fa688b75b59aecd0c3a2a4) | 89510758 | 327313 | 3409 |
| commit A | [0x70e0b225ff1168d6b6793be185de869ca4dbb66f3b13a176a72859daed1a4e84](https://testnet.monadscan.com/tx/0x70e0b225ff1168d6b6793be185de869ca4dbb66f3b13a176a72859daed1a4e84) | 89510797 | 68112 | 4643 |
| commit B | [0x6842b8ebbb34d92be3bcb50fabe10b593c6d890b55ed41aa7bde0bf3d85f31b9](https://testnet.monadscan.com/tx/0x6842b8ebbb34d92be3bcb50fabe10b593c6d890b55ed41aa7bde0bf3d85f31b9) | 89510797 | 68112 | 4472 |
| reveal A | [0x84a9cfb39c59a97be639745cd614f62c66989a7e632e87dbb40ff8223e6c19d9](https://testnet.monadscan.com/tx/0x84a9cfb39c59a97be639745cd614f62c66989a7e632e87dbb40ff8223e6c19d9) | 89510832 | 142363 | 4456 |
| reveal B | [0x91f0ec3725d99c5e766f4d27eea01d0c3015ad53cfd1cd21abd4d7ec39ae2b29](https://testnet.monadscan.com/tx/0x91f0ec3725d99c5e766f4d27eea01d0c3015ad53cfd1cd21abd4d7ec39ae2b29) | 89510832 | 142369 | 3186 |
| resolve A | [0xf34295a9f76813dfface2db6517ae24d77a563e7458aa8fca3e39c519a14a15a](https://testnet.monadscan.com/tx/0xf34295a9f76813dfface2db6517ae24d77a563e7458aa8fca3e39c519a14a15a) | 89510862 | 129241 | 1397 |
| taxi B | [0x4904c7a16961fbd2024cf6f71fa1fedb4f6fb7235dd903d82d082e996bcb94c9](https://testnet.monadscan.com/tx/0x4904c7a16961fbd2024cf6f71fa1fedb4f6fb7235dd903d82d082e996bcb94c9) | 89510919 | 72663 | 2436 |
| billboard B | [0xdfa437c4ce7f03234c9722a5e2520790bedc3a221f0717a621f8e375df446422](https://testnet.monadscan.com/tx/0xdfa437c4ce7f03234c9722a5e2520790bedc3a221f0717a621f8e375df446422) | 89510981 | 177924 | 1416 |

- A motor 1, turbo 1, bir bomba ve iki nitro ile 200 MKR harcadı. Mayın yuva 4'te, kalan enerji 90 ve MKR 0.
- B zırh 1, lastik 1 ve iki kalkanla 160 MKR harcadı. Bariyer yedek yuva 14'te, kalan enerji 80 ve MKR 40. Sunucu ve tarayıcı adaptörleri aynı sonucu kabul etti.
- B [Sarı Taksi'yi](../contracts/deployments/payment-taxi.json) 0,01 Test MON'a aldı. VehiclePurchased ve sahiplik doğrulandı. A yalnızca başlangıç aracına sahip.
- B [1 numaralı panoyu](../contracts/deployments/payment-billboard.json) 0,005 Test MON'a kiraladı. BillboardRented, creativeId 2 ve kiralama kaydı eşleşti. MAKAROCOIN 19 Aralık 15.40.20 ile 20 Aralık 2026 15.40.20 arasında aktif (TSİ). Kontrol sırasında 2 ve 3 boştu.
- [Tur 0](../contracts/deployments/round-v2-1797683868318.json) ve [tur 1](../contracts/deployments/round-v2-1797683920869.json) RPC hatalarıyla yarım kaldı. Tur 0'ın açılışı sonradan doğrulandı. Tur 1'de yalnızca B'nin commit makbuzu var. İkisi de başarısız tur olarak tutuldu.
- Ana RPC üzerinden 89511148 numaralı kesinleşmiş blokta 14 makbuzun durum, blok ve gas bilgileri tekrar kontrol edildi. Toplam ağ ücreti 0,481860546 Test MON. İki ödeme eklenince cüzdanlardan 0,496860546 Test MON çıktı. A 1,617652898, B 1,930205702 ve C 2,955280854 Test MON kaldı.
- [Resmî RPC listesindeki](https://docs.monad.xyz/developer-essentials/testnet) https://rpc-testnet.monadinfra.com yerel CLI için kullanıldı. Aralıklı HTTP hatalarında okumalar yeniden deneniyor. İmzalı işlem tekrar gönderilmiyor.

## Yerel doğrulama

Node 22.23.5, npm 10.9.9, viem 2.58.14, Forge ve Anvil 1.7.1. Solc 0.8.28+commit.7893614a, Cancun, via IR, optimizer 200. Uygulamada 124/124, Solidity'de 34/34 test geçti. Lint ve build geçti. Vite büyük paket uyarısı verdi.

| Anvil provası · contracts dizininde | Sonuç |
|---|---|
| `node smoke.mjs` | V2 iki hesap, altı işlem, 811154 gas ölçülen tur. 16 fiyat, geçilebilir yerleşim, stratejiler, enerji ve iki adaptör doğrulandı. A 200, B 160 MKR harcadı. Kalan 0 ve 40 MKR. Dört oyunculu V2 kapsamı Forge testinde. |
| `node vehicles/smoke.mjs` | Araç 0 ücretsiz. Araç 1 için 0.01 MON, 47846 gas. Olay, alıcıya özel sahiplik ve tekrar satın alma engeli geçti. |
| `node billboards/smoke.mjs` | Pano 1, MAKAROCOIN 2, 0.005 MON, 159867 gas. Pano 2 ve 3 boş kaldı. Derlenmiş çalışma kodu özeti adaptörle eşleşti. |
| `node market-smoke.mjs` | Ön kontrol işlem göndermedi. Makbuzu yeniden doğrulama ve tekrar denemeler ikinci ödeme üretmedi. |

Geliştirme ve yerel üretimde iki WebSocket istemcisi aynı odaya katıldı. Üretim /health başarılı. Canlı Vercel ana sayfası HTTP 200, Render /health başarılı, Vercel origin ile /multiplayer bağlantısı açıldı. İki fiziksel bilgisayarda cüzdan imzalı yarış henüz denenmedi.

## Koordinatör için üretim ayarları

Mevcut çalışan WebSocket adresini ve izin listesindeki diğer originleri koruyun.

### Vercel

```dotenv
VITE_MULTIPLAYER_URL=wss://monarush.onrender.com/multiplayer
VITE_MONAD_CONTRACT=0x86aceBc81880B4Ff0eBe0584943db87FeFd8d324
VITE_VEHICLE_GARAGE_CONTRACT=0x9a0f0473027e7852558dde80cba5b2531d183f00
VITE_BILLBOARD_MARKET_CONTRACT=0x50733b900801bf09efe41452005f58788d5b6b19
```

### Render

```dotenv
MONAD_CONTRACT=0x86aceBc81880B4Ff0eBe0584943db87FeFd8d324
VEHICLE_GARAGE_CONTRACT=0x9a0f0473027e7852558dde80cba5b2531d183f00
MONAD_RPC_URL=https://testnet-rpc.monad.xyz
ALLOWED_ORIGINS=https://monarush.vercel.app
```

Yalnızca bu public ayarları kullanın. Yerel cüzdan dosyası platformlara yüklenmez. Gerçek adreslerle yerel build, npm start, /health, iki WebSocket istemcisi ve sunucudan tur 2 okuması geçti.

## İki bilgisayarla demo

1. Render'ı yeniden başlatın, Vercel'i yeni adreslerle derleyin. /health ve WebSocket bağlantısını kontrol edin. İki farklı test hesabıyla 10143 ağını seçin.
2. B'de taksi sahipliğini, sahip olmayan hesapta başlangıç aracını ve kiralama süresi içindeyse ilk panoda MAKAROCOIN'i kontrol edin.
3. Testnet odasını açıp kodla katılın. Kimlik imzalarını tamamlayın. Seçimleri önceden hazırlayın. A turu açınca iki cihazdan paralel olarak ilk 20 saniyede commit, sonraki 10 saniyede reveal onaylayın.
4. Tek oyuncu resolve göndersin. İki cihazda yerleşimi, MKR ve enerjiyi karşılaştırın. Geri sayımdan sonra yarışı bitirin. Başarısız işlemde makbuzu inceleyin ve turu başarılı saymayın.

## Operatör notları

Bu dağıtımlar tamamlandı. Yeniden dağıtmayın. Aşağıdaki adımlar kurtarma ve sonraki sürümler için referanstır.

## Sıralı yayın ve kanıt

1. [Kurulumu](MONAD-TESTNET.md) tamamlayın. Yalnızca Test MON içeren ayrı A, B ve C hesaplarını ve yetkili iki gelir adresini Git dışındaki 0600 izinli `contracts/.env.testnet` dosyasına girin. Mevcut dağıtım varsa önce manifest, hesap geçmişi ve yerel günlükleri karşılaştırın. Manifestlerin yedeğini Git dışında tutun.
2. `contracts` içinde `forge build` çalıştırın. `node deploy-testnet.mjs` ön kontrolünden sonra yalnızca yeni dağıtım gerekiyorsa `node deploy-testnet.mjs --broadcast-monad-testnet` çalıştırın. A'nın makbuzu kesinleşince v2 kaydını kontrol edin. V1 alanlarını koruyun.
3. [Garaj](VEHICLE-MARKET.md) için `node --env-file=.env.testnet vehicles/deploy.mjs` ile A'nın latest ve pending nonce değerlerini kontrol edin. Yalnız bu işlem için eşleşen sayıyı VEHICLE_RESERVED_NONCE ortam değişkeniyle komuta verin ve aynı komuta `--broadcast-monad-testnet` ekleyin. vehicles.json yazılana kadar ilerlemeyin.
4. [Reklam](BILLBOARD-MARKET.md) için C ile `node --env-file=.env.testnet billboards/deploy.mjs` çalıştırın. Bakiyeyi, tahmini ve alıcıyı kontrol ettikten sonra aynı komuta `--broadcast-billboard-testnet` ekleyin. Her dağıtımı ayrı commit ile kaydedin.
5. Kesintide `.env.deployment-journal-v2`, `.env.vehicle-journal` ve `.env.billboard-journal` kayıtlarını koruyun. Hash varsa bayraksız doğrulayın. Hash yoksa önce gönderici geçmişini inceleyin.
6. `node testnet-smoke.mjs --broadcast-monad-testnet` yeni tur açar. deployments/round-v2-*.json içinde createRound, iki commit, iki reveal ve resolve için hash, blok, makbuz, gas, explorer ve süreleri kontrol edin. Yalnız altı başarılı işlem ve verified=true olan turu raporlayın.
7. B ile sırasıyla `node testnet-market.mjs taxi` ve `node testnet-market.mjs billboard` ön kontrollerini yapın. Her adımın yayınında aynı komuta `--broadcast-monad-testnet` ekleyin. Yalnızca bir taksi ve pano 1 için MAKAROCOIN alınır. İki ödeme için toplam 0.015 Test MON ve gas gerekir. deployments/payment-*.json kayıtlarını ve frontend okumalarını kontrol edin. Hash eksikse tekrar ödeme yapmayın.

### Kaynak doğrulaması

Her deployment için kesinleşmiş bytecode kontrolünden sonra aynı kaynak commit ve Foundry ayarlarıyla aşağıdaki komutları kullanın. Shell değişkenleri doğrulanmış public adreslerdir. Alıcılar ilgili manifestten alınır. Her komutun Sourcify sonucunu ve Monadscan görünürlüğünü ayrıca kaydedin.

```sh
verify_monad_source() {
  forge verify-contract "$@" --chain 10143 --verifier sourcify \
    --verifier-url https://sourcify-api-monad.blockvision.org/ --watch
}
verify_monad_source "$RACE" src/RaceRoomV2.sol:RaceRoomV2
verify_monad_source "$GARAGE" src/VehicleGarage.sol:VehicleGarage --constructor-args "$(cast abi-encode 'constructor(address)' "$VEHICLE_RECIPIENT")"
verify_monad_source "$MARKET" src/BillboardMarket.sol:BillboardMarket --constructor-args "$(cast abi-encode 'constructor(address)' "$BILLBOARD_RECIPIENT")"
```
