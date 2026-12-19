# MONARUSH araç mağazası

## Katalog ve erişim

| ID | Model | Garaj | Fiyat |
| --- | --- | --- | --- |
| 0 | rio · Kia Rio Sedan | Starter | Ücretsiz, cüzdansız |
| 1 | linea · Taksi çıkması Linea | Sarı Taksi | 0.01 test MON |
| 2 | tipo | Fiat Tipo Sedan | Ücretsiz |
| 3 | broadway | Renault Broadway | Ücretsiz |
| 4 | clio | Renault Clio RS Line | Ücretsiz |
| 5 | carry | Suzuki Carry Minivan | Ücretsiz |
| 6 | isuzu | 2006 Isuzu Elf | Ücretsiz, yerel model |
| 7 | beetle | 1968 Volkswagen Beetle · 34 FE 397 | Ücretsiz |
| 8 | corolla | Toyota Corolla E170 · 38 COR 17 | Ücretsiz |

`src/market/vehicles/catalog.ts` istemci ve sunucu tarafından paylaşılır. Yeni bir araç için önce gerçek modeli ve kontrat fiyatını ekleyin, ardından kataloğu ve socket izin listesini güncelleyin. Mevcut yükleyici yerel GLB yoksa prosedürel Linea gösterir. Satın alma sürüş fiziğini değiştirmez. Sahiplik bu kontrat adresindeki kalıcı, devredilemeyen kayıttır. Yeni bir kontrata kendiliğinden taşınmaz.

## Ortam ve işlem

Node sürümünü `.nvmrc` ile seçin. Kök dizinde `npm ci` ve `npm --prefix contracts ci` çalıştırın. İstemcide derleme sırasında `VITE_VEHICLE_GARAGE_CONTRACT`, sunucuda çalışma sırasında `VEHICLE_GARAGE_CONTRACT` aynı doğrulanmış adresi kullanmalı. Garaj Monad Testnet 10143 ve https://testnet-rpc.monad.xyz kullanır. Adres eksikse ücretsiz araç ve önizlemeler açık kalır.

1. Kartla önizle, cüzdan bağla. Bağlanmadan önce görünen fiyat katalog referansıdır. Bağlanınca ağ, bytecode, `vehiclePrice` ve `ownsVehicle` okunur.
2. Satın alma öncesi tekrar kontrol edilir. Fiyat değiştiyse yeni onay gerekir. Simülasyondan sonra yalnızca `buyVehicle(1)` için native test MON ve ağ ücreti onaylanır.
3. İşlem hash'i Monadscan bağlantısını açar. Başarılı makbuzda hash, alıcı kontrat, gönderen ve aynı kontratın `VehiclePurchased` olayındaki hesap, araç ve fiyat eşleşmelidir. Sahiplik tekrar okununca “Aracı seç” açılır.
4. Zaman aşımında aynı sekmede “İşlemi kontrol et” mevcut hash'i sorgular. Bekleyen hash bellektedir. Sayfa yenilendiyse yeniden bağlanıp cüzdan geçmişini kontrol edin. Ağ veya hesap değişimi yerel yetkiyi siler ve seçili taksiyi Starter'a çevirir.
5. App açılışta yalnızca modeli mevcut olan ücretsiz seçimi geri yükler. LocalStorage sahiplik kanıtı olarak kullanılmaz.

## Yeni araçları sonradan ücretli açmak

Katalogdaki kalıcı ID’leri koruyun. Ücretsiz araçlar için istemci kontrata sorgu yapmaz. Bir aracı ücretliye almak için önce ödeme kontratında o ID'nin fiyatını ve sahiplik kontrolünü destekleyin. Şu anki VehicleGarage yalnızca 0 ve 1 kimliklerini tanır. Ardından ilgili satırda `access` değerini `contract` yapın ve `reference` fiyat metnini güncelleyin. Ücretli seçimin sürüşe açılması için garaj sahiplik doğrulaması ister. Socket tarafında yeni ücretli araçların model anahtarı tek başına kabul edilmez. Aşağıdaki imza akışını bağlayın ve doğrulanmış araçların yayınlanmasını sağlayın. Token ödemesi için native MON dışında bir para birimi seçilirse ödeme adaptörünü ve kontratı da değiştirin.

## Model kaynakları

[Toyota Corolla E170](../README.md#toyota-corolla-e170) modeli Blender Boy tarafından hazırlanmıştır. Uyarlama CC BY-SA 4.0 lisanslıdır.

GLB dosyalarındaki üretici ve lisans bilgileri temel alındı. Garaj kaynak bağlantılarını da gösterir. Geometri sadeleştirildi, dokular sıkıştırıldı ve oyun eksenlerine uyarlandı. Orijinal dosyalar masaüstünde korunur.

- Nieve5677 — [Fiat Tipo Sedan](https://sketchfab.com/3d-models/fiat-tipo-sedan-c70f3955a9cd442f8c719f8c198ec3df) ve [Renault Clio RS Line](https://sketchfab.com/3d-models/renault-clio-rs-line-52290215ad774f58a68452c20503bf28), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- ARDmation — [Renault Broadway](https://sketchfab.com/3d-models/renault-broadway-6cb18fbc481742328e71a59ed5303e62), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Çift araç sahnesinden bir araç ayrıldı.
- ProPolyModels — [Suzuki Carry Minivan](https://sketchfab.com/3d-models/suzuki-carry-minivan-5c0007c0c6ed4d298b8c80646efa09d2), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Gövdeden kopuk parçalar çıkarıldı. Ön tekerlekler düz hizalandı ve dört tekerlek kendi ekseninde hareket edecek şekilde ayrıldı.
- ActsOfDoge — [2006 Isuzu Elf](https://sketchfab.com/3d-models/2006-isuzu-elf-a2e86b9db3ff4636a4164de55c4f430e), Sketchfab Standard. İskelet kaldırıldı. Dağıtım izni doğrulanmadığı için `src/market/vehicles/models/isuzu.local.glb` Git dışında tutulur. Yerel dosya mevcutsa **dist içine dahil edilir**. Bu derlemeyi paylaşmadan önce izinleri kontrol edin. Dosya yoksa kart gizlenir, uzaktaki araç Rio olarak çizilir.
- Ddiaz Design — [1968 Volkswagen Beetle](https://sketchfab.com/3d-models/1968-volkswagen-beetle-969a477451ee40bb8e715ec0907d187e), [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Sıkıştırılmış model aynı lisansla paylaşılır. Oyun ön ve arka tamponlara 34 FE 397 plakasını ekler. Modeli ticari kullanım veya ücretli araç planına almadan önce izin durumunu doğrulayın.

## Dağıtım

`cd contracts && forge test` ile test edin. Aşağıdaki komutlar depo kökünde çalışır. Dağıtım için yetkili test ortamında `MONAD_TEST_KEY_A` ve gelir çekebilen sabit adres `VEHICLE_RECIPIENT` gerekir. Gizli değişkenler tarayıcıya aktarılmamalı.

1. `node contracts/vehicles/deploy.mjs` derler, chain ID, son ve bekleyen nonce ile gaz tahminini kontrol eder. Yayın bayrağı yokken güvenli biçimde durur.
2. Aynı hesabı kullananlarla yayın zamanını ve nonce'u ayırın. Yalnızca ayrılan değeri `VEHICLE_RESERVED_NONCE` olarak ayarlayıp `node contracts/vehicles/deploy.mjs --broadcast-monad-testnet` çalıştırın. Betik tek başına başka süreçleri kilitlemez.
3. Kesinti olursa yeni işlem göndermeden mevcut hash'i `VEHICLE_DEPLOY_TX` olarak ayarlayın ve ilk komutu çalıştırın. Aynı kaynak, derleyici ve alıcı gerekir. Oluşturma verisi, makbuz, kesinleşmiş blok, bytecode, alıcı, fiyat ve ücretsiz erişim kontrolünden sonra `contracts/deployments/vehicles.json` yazılır. Kaydı ve explorer bağlantısını doğrulayın. Geliri yalnızca sabit alıcı `withdraw()` ile kendi adresine çekebilir.

## Multiplayer

Sunucu oyuncuyu ücretsiz araçla kabul eder. Ücretli seçimde istemci vehicle:request ile adres gönderir. Sunucu oda, oyuncu, kontrat ve tek kullanımlık nonce içeren 60 saniyelik vehicle:challenge üretir. Cüzdan imzası vehicle:proof ile gelir. Sunucu imzayı ve kontrattaki sahipliği doğrular ve vehicle:result ile sonucu bildirir. Başarıya kadar tüm konum mesajlarında ücretli model kaldırılır. Araç değişimi, vehicle:clear veya bağlantı kapanışı izni temizler.
