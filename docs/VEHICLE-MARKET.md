# MONARUSH araç mağazası

## Katalog ve erişim

| ID | Model | Garaj | Fiyat |
| --- | --- | --- | --- |
| 0 | rio · Kia Rio Sedan | Starter | Ücretsiz, cüzdansız |
| 1 | linea · Taksi çıkması Linea | Sarı Taksi | 0.01 test MON |

`src/market/vehicles/catalog.ts` istemci ve sunucu tarafından paylaşılır. Yeni bir araç için önce gerçek modeli ve kontrat fiyatını ekleyin, ardından kataloğu ve socket izin listesini güncelleyin. Mevcut yükleyici yerel GLB yoksa prosedürel Linea gösterir. Satın alma sürüş fiziğini değiştirmez. Sahiplik bu kontrat adresindeki kalıcı, devredilemeyen kayıttır. Yeni bir kontrata kendiliğinden taşınmaz.

## Ortam ve işlem

Node sürümünü `.nvmrc` ile seçin. Kök dizinde `npm ci` ve `npm --prefix contracts ci` çalıştırın. İstemcide derleme sırasında `VITE_VEHICLE_GARAGE_CONTRACT`, sunucuda çalışma sırasında `VEHICLE_GARAGE_CONTRACT` aynı doğrulanmış adresi kullanmalı. Garaj Monad Testnet 10143 ve https://testnet-rpc.monad.xyz kullanır. Adres eksikse ücretsiz araç ve önizlemeler açık kalır.

1. Kartla önizle, cüzdan bağla. Bağlanmadan önce görünen fiyat katalog referansıdır. Bağlanınca ağ, bytecode, `vehiclePrice` ve `ownsVehicle` okunur.
2. Satın alma öncesi tekrar kontrol edilir. Fiyat değiştiyse yeni onay gerekir. Simülasyondan sonra yalnızca `buyVehicle(1)` için native test MON ve ağ ücreti onaylanır.
3. İşlem hash'i Monadscan bağlantısını açar. Başarılı makbuzda hash, alıcı kontrat, gönderen ve aynı kontratın `VehiclePurchased` olayındaki hesap, araç ve fiyat eşleşmelidir. Sahiplik tekrar okununca “Aracı seç” açılır.
4. Zaman aşımında aynı sekmede “İşlemi kontrol et” mevcut hash'i sorgular. Bekleyen hash bellektedir. Sayfa yenilendiyse yeniden bağlanıp cüzdan geçmişini kontrol edin. Ağ veya hesap değişimi yerel yetkiyi siler ve seçili taksiyi Starter'a çevirir.
5. Mevcut App, seçim tercihini açılışta doğrudan okuyor. Garage statik import sırasında eski Linea tercihini temizler. App ileride tembel yüklemeye geçerse bu kontrolü RoomClient oluşturulmadan önce App'e taşıyın. LocalStorage hiçbir zaman sunucu kanıtı olamaz.

## Dağıtım

`cd contracts && forge test` ile test edin. Aşağıdaki komutlar depo kökünde çalışır. Dağıtım için yetkili test ortamında `MONAD_TEST_KEY_A` ve gelir çekebilen sabit adres `VEHICLE_RECIPIENT` gerekir. Gizli değişkenler tarayıcıya aktarılmamalı.

1. `node contracts/vehicles/deploy.mjs` derler, chain ID, son ve bekleyen nonce ile gaz tahminini kontrol eder. Yayın bayrağı yokken güvenli biçimde durur.
2. Aynı hesabı kullananlarla yayın zamanını ve nonce'u ayırın. Yalnızca ayrılan değeri `VEHICLE_RESERVED_NONCE` olarak ayarlayıp `node contracts/vehicles/deploy.mjs --broadcast-monad-testnet` çalıştırın. Betik tek başına başka süreçleri kilitlemez.
3. Kesinti olursa yeni işlem göndermeden mevcut hash'i `VEHICLE_DEPLOY_TX` olarak ayarlayın ve ilk komutu çalıştırın. Aynı kaynak, derleyici ve alıcı gerekir. Oluşturma verisi, makbuz, kesinleşmiş blok, bytecode, alıcı, fiyat ve ücretsiz erişim kontrolünden sonra `contracts/deployments/vehicles.json` yazılır. Kaydı ve explorer bağlantısını doğrulayın. Geliri yalnızca sabit alıcı `withdraw()` ile kendi adresine çekebilir.

## Multiplayer

Sunucu oyuncuyu ücretsiz araçla kabul eder. Ücretli seçimde istemci vehicle:request ile adres gönderir. Sunucu oda, oyuncu, kontrat ve tek kullanımlık nonce içeren 60 saniyelik vehicle:challenge üretir. Cüzdan imzası vehicle:proof ile gelir. Sunucu imzayı ve kontrattaki sahipliği doğrular ve vehicle:result ile sonucu bildirir. Başarıya kadar tüm konum mesajlarında ücretli model kaldırılır. Araç değişimi, vehicle:clear veya bağlantı kapanışı izni temizler.
