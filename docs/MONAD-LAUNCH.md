# MONARUSH · Monad Testnet lansman kaydı

**19 Aralık 2026 · Gerçek işlemler bekliyor.** Yerel dosyada üç test hesabı ve iki gelir alıcısı boş. RPC chain ID 10143 ve finalized blok 89508445 okundu. Kayıtlarda daha önce yayımlanmış bir kontrat, işlem günlüğü veya gerçek makbuz bulunmadı. Foundry dry-run kayıtları yalnızca simülasyondur.

| Kontrat ve görevi | Adres, işlem hash'i ve blok | Zincir kodu ve kaynak doğrulaması | Testnet sonucu |
|---|---|---|---|
| RaceRoomV2 · 200 MKR, strateji, tuzaklar ve enerji | [v2 kaydı](../contracts/deployments/monad-testnet.json) boş | Bekliyor | Altı yarış işlemi gönderilmedi |
| VehicleGarage · ücretsiz başlangıç aracı ve Sarı Taksi sahipliği | vehicles.json henüz oluşmadı | Bekliyor | Satın alma ve sahiplik bekliyor |
| BillboardMarket · üç panoda 24 saatlik kiralama | [Kayıt](../contracts/deployments/billboards.json) boş | Bekliyor | Kiralama gönderilmedi, aktif pano doğrulanmadı |

[Resmî ağ bilgileri](https://docs.monad.xyz/developer-essentials/testnet) · [Testnet Monadscan](https://testnet.monadscan.com/) · [Foundry kaynak doğrulaması](https://docs.monad.xyz/guides/verify-smart-contract/foundry). Adrese veya işleme özel explorer bağlantısı, gerçek gas, işlem onay süresi ve Testnet tur süresi henüz yok.

## Yerel doğrulama

Node 22.23.5, npm 10.9.9, viem 2.58.14, Forge ve Anvil 1.7.1. Solc 0.8.28+commit.7893614a, Cancun, via IR, optimizer 200. Uygulamada 124/124, Solidity'de 34/34 test geçti. Lint ve build geçti. Vite büyük paket uyarısı verdi.

| Anvil provası · contracts dizininde | Sonuç |
|---|---|
| `node smoke.mjs` | V2 iki hesap, altı işlem, 811154 gas ölçülen tur. 16 fiyat, geçilebilir yerleşim, stratejiler, enerji ve iki adaptör doğrulandı. A 200, B 160 MKR harcadı. Kalan 0 ve 40 MKR. Dört oyunculu V2 kapsamı Forge testinde. |
| `node vehicles/smoke.mjs` | Araç 0 ücretsiz. Araç 1 için 0.01 MON, 47846 gas. Olay, alıcıya özel sahiplik ve tekrar satın alma engeli geçti. |
| `node billboards/smoke.mjs` | Pano 1, MAKAROCOIN 2, 0.005 MON, 159867 gas. Pano 2 ve 3 boş kaldı. Derlenmiş çalışma kodu özeti adaptörle eşleşti. |
| `node market-smoke.mjs` | Ön kontrol işlem göndermedi. Makbuzu yeniden doğrulama ve tekrar denemeler ikinci ödeme üretmedi. |

Geliştirme ve yerel üretimde iki WebSocket istemcisi aynı odaya katıldı. Üretim /health başarılı. Canlı Vercel ana sayfası HTTP 200, Render /health başarılı, Vercel origin ile /multiplayer bağlantısı açıldı. İki fiziksel bilgisayarda cüzdan imzalı yarış henüz denenmedi.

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

## Koordinatör için üretim ayarları

Platform ayarları değiştirilmedi. Mevcut çalışan URL ve izin listesini koruyun. Adresler doğrulanana kadar kontrat alanlarına değer girmeyin.

| Vercel build | Render runtime | Değer veya contracts/deployments altındaki kaynak |
|---|---|---|
| VITE_MULTIPLAYER_URL | — | wss://monarush.onrender.com/multiplayer |
| VITE_MONAD_CONTRACT | MONAD_CONTRACT | monad-testnet.json → v2.contractAddress |
| VITE_VEHICLE_GARAGE_CONTRACT | VEHICLE_GARAGE_CONTRACT | vehicles.json → address |
| VITE_BILLBOARD_MARKET_CONTRACT | — | billboards.json → contractAddress |
| — | MONAD_RPC_URL | https://testnet-rpc.monad.xyz |
| — | ALLOWED_ORIGINS | https://monarush.vercel.app mevcut listede kalmalı |

## İki bilgisayarla demo

1. Render'ı yeniden başlatın, Vercel'i yeni adreslerle derleyin. /health ve WebSocket bağlantısını kontrol edin. İki farklı test hesabıyla 10143 ağını seçin.
2. B'de taksi sahipliğini, sahip olmayan hesapta başlangıç aracını ve kiralama süresi içindeyse ilk panoda MAKAROCOIN'i kontrol edin.
3. Testnet odasını açıp kodla katılın. Kimlik imzalarını tamamlayın. Seçimleri önceden hazırlayın. A turu açınca iki cihazdan paralel olarak ilk 20 saniyede commit, sonraki 10 saniyede reveal onaylayın.
4. Tek oyuncu resolve göndersin. İki cihazda yerleşimi, MKR ve enerjiyi karşılaştırın. Geri sayımdan sonra yarışı bitirin. Başarısız işlemde makbuzu inceleyin ve turu başarılı saymayın.
