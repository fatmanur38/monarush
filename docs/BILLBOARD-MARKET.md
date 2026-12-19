# MONARUSH · Kayseri reklam alanları

## Menü bağlantısı

Koordinatör, ana menüde bir açma düğmesi ile aşağıdaki bileşeni koşullu render edebilir. Modal açıkken menüyü ve sürüş girdi işleyicilerini devre dışı tut. Kapatma ve Escape aynı callback'i çağırır. Şehir katmanını ikinci kez ekleme.

```tsx
import { BillboardMarket } from './components/BillboardMarket';

{marketOpen && <BillboardMarket onClose={() => setMarketOpen(false)} />}
```

Panel kendi CSS dosyasını yükler. Sahne ve panel aynı veri kaynağını kullanır. Mevcut menü bu dalda değişmedi. Kontrat tanımlanmadan katalog ve örnek fiyatlar incelenebilir. Zincir okunamıyorsa durum bilinmiyor olarak gösterilir ve ödeme kapalıdır.

## Konumlar

`City.tsx` Kayseri bölge verisi yüklendiğinde tek bir `sivas-billboards` katmanı ekler. Konumlar ortak `lengthMeters`, `point` ve `pose` dönüşümlerinden gelir. Sürüş yönünde sağ taraf negatif ofsettir.

| ID | Alan | Pist oranı | Sivas v1 mesafesi | Sağ ofset | Genişlik | 24 saatlik test MON |
|---|---|---:|---:|---:|---:|---:|
| 1 | Start Zone | %8 | 20 m | 15 m | 7,4 m | 0,005 |
| 2 | Mid Race | %52 | 130 m | 15 m | 10 m | 0,008 |
| 3 | Finish Zone | %97 | 242,5 m | 17 m | 11 m | 0,010 |

Her pano birleştirilmiş taşıyıcı geometri ve 16:9 yüzey kullanır. En fazla altı çizim çağrısı, ortak yüzey geometrisi ve reklam başına bir texture vardır. 220 m dışındaki gruplar gizlenir. Katman kaldırılınca renderer, geometri, malzeme ve texture kaynakları serbest bırakılır. Son abone ayrıldığında sayaçlar durur ve önceki okumaların sonuçları atılır.

## Reklam ve kiralama

Onaylı creativeId değerleri 1 MONARUSH, 2 MAKAROCOIN, 3 ERU Blockchain, 4 FATOKILL ve 5 Your Brand Here. Bunlar örnek reklamlardır. Dış URL ve kullanıcı dosyası alınmaz. Herhangi bir görseli değiştirmek aktif kiralamaları da etkiler. Katalog kimliklerini sabit tut. Yeni ID eklemek mevcut sürümde kontrat ve istemci güncellemesi gerektirir.

`BillboardMarket.sol` ödemeyi native test MON olarak alır. Her ID için son kayıt saklanır. `isAvailable`, blok zamanı bitişe ulaştığında true döner. Eski kayıt tarihçe olarak okunabilir. Süreyi sonlandırmak için işlem gönderilmez. `withdraw()` yalnız constructor içinde belirlenen alıcı tarafından çağrılabilir ve tüm bakiyeyi o adrese yollar. Bu adres sonradan değiştirilemez.

İstemci Monad Testnet 10143 üzerinde çalışma kodunu, hesabı ve fiyatı kontrol eder. Simülasyon ve kullanıcı onayından sonra iki onay, makbuz, BillboardRented olayı, blok ve kesinleşmiş kayıt eşleşmelidir. İşlem hash'i varsa yeniden doğrulama ikinci ödeme göndermez. Açık paneli kapatırsan bekleyen işlemin hash'ini cüzdan geçmişinden kontrol et. Diğer istemciler 20 saniyede bir kesinleşmiş bloktan okur. Geri sayım aradaki saniyeleri yerel monoton saatle hesaplar. RPC kesilirse varsayılan görseller kullanılır.

## Kurulum ve prova

Kökte `npm test`, `npm run lint`, `npm run build` çalıştır. Kontrat bağımlılıkları için mevcut `contracts` dizinini kullan.

```sh
cd contracts
forge build
forge test
node billboards/smoke.mjs
```

Prova geçici Anvil üzerinde çalışır. Yerel cüzdan kontrolleri için 10143 kimliğini taklit eder. Yalnızca loopback RPC kullanır. Ücretli Testnet işlemi göndermez. Kontrat veya derleyici ayarları değişirse yeni runtime hash'ini derlenen çıktı üzerinden gözden geçir. Adapter farklı bytecode'u reddeder.

## Monad Testnet dağıtımı

Test MON bakiyesi bulunan, diğer agentların kullanmadığı bağımsız test hesabını yalnızca yerel CLI ortamına `BILLBOARD_TEST_KEY` olarak tanımla. `BILLBOARD_RECIPIENT` gelir alacak açık adrestir. Bu adrese erişimi önceden doğrula. Anahtarı tarayıcıya, kaynak koduna ya da VITE değişkenlerine ekleme. Yarış cüzdanları aynı ortamda tanımlıysa araç eşleşen hesabı reddeder. Diğer işlemlerde kullanılan hesapları otomatik keşfedemez.

```sh
cd contracts
forge build
node billboards/deploy.mjs
# Ayrı test hesabıyla gerçek Testnet yayını istendiğinde
node billboards/deploy.mjs --broadcast-billboard-testnet
```

Yayın öncesi kontrol ve açık yayın ayrı adımlardır. Kesintide `contracts/.env.billboard-journal` kaydını koru. Hash varsa aynı komut bayraksız doğrulamayı sürdürür. Boş kayıtta önce hesap geçmişini incele. Doğrulanan açık bilgiler `contracts/deployments/billboards.json` içine yazılır. Bu dalın tesliminde adres ve hash boş bırakıldı.

Yalnız doğrulanmış adresi tüm oyuncuların kullandığı frontend derlemesinde `VITE_BILLBOARD_MARKET_CONTRACT` olarak ayarla. Tarayıcı RPC adresi https://testnet-rpc.monad.xyz ve işlem bağlantıları [Monadscan Testnet](https://testnet.monadscan.com/) üzerindedir. Yarış kontratı ve MKR bakiyesi bağımsızdır.
