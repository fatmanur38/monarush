# MONARUSH · Monad Testnet doğrulaması

**Durum** — RPC erişimi ve yerel provalar başarılı. İki ayrı, test MON bakiyeli hesap yapılandırılmadığı için gerçek deployment ve oyun işlemleri yapılmadı. [Deployment kaydı](../contracts/deployments/monad-testnet.json) içindeki null alanlar doğrulanmamış bilgileri gösterir. Adres, deployment bloğu, işlem hash'leri, explorer kaynak doğrulaması ve gerçek ağ süreleri henüz yok. Depo geçmişinde ve yerel yapılandırmada mevcut bir dağıtım kanıtı bulunamadı. Harici bir dağıtım varsa önce operatörden adres ve işlem hash'i alın.

Güncel V2 ve pazar sonuçları için [lansman kaydına](MONAD-LAUNCH.md) bakın.

## Ağ ve oyun

[Resmî Monad ağ bilgileri](https://docs.monad.xyz/developer-essentials/testnet) ile karşılaştırılan ağ 10143, açık RPC https://testnet-rpc.monad.xyz ve [explorer Monadscan](https://testnet.monadscan.com/). Sadece [test MON](https://faucet.monad.xyz) kullanın. Salt ve seçimler reveal aşamasına kadar cihazda kalır. RaceRoom gizli seçimlerin bağlayıcılığını, yerleşimi ve kalan enerjiyi belirler. Araç konumları, kutular, davetler ve yarış sonucu sunucudadır.

Sivas v1 pist özeti, [track.json](../server/track.json) dosyasının anahtar sırasını koruyan sıkıştırılmış JSON'unun SHA-256 değeridir. Derlenmiş kontrat, sunucu ve istemci için beklenen değer `0x3e2aa6ab4c40dc559cb9c59cda4fab74c6372abe5bc425080da5304edbc9448f`. Pist sürümü 1, RaceRoomV2 kural sürümü 2. Yuva 3–14, alan sırası sağ, orta, sol. Türler mayın 1, buz 2, bariyer 3. Kabul edilen seçim 100 enerjiden sırasıyla 10, 15 veya 20 düşürür. Yuva 0 yerleşim olmadığını belirtir.

## Kurulum

Node 22.23.5, npm 10.9.9, Foundry 1.7.1, solc 0.8.28+commit.7893614a, viem 2.58.14 ile kontrol edildi. Komutları depo kökünde başlatın.

```sh
nvm use
npm ci
npm --prefix contracts ci
npm test
npm run lint
npm run build
cd contracts
forge build
forge test -vvv
node smoke.mjs
node timing.mjs
```

İki ayrı boş test hesabı hazırlayın. Kişisel cüzdan kullanmayın. A deployment, tur açma ve çözümleme ücretlerini de karşılar. Yerel dosyayı yalnızca yoksa oluşturun.

```sh
(umask 077; test -e .env.testnet || cp .env.example .env.testnet)
chmod 600 .env.testnet
```

Yerel editörle sadece `contracts/.env.testnet` içinde `MONAD_TEST_KEY_A` ve `MONAD_TEST_KEY_B` alanlarına ayrı test hesaplarını tanımlayın. Dosya Git dışında kalır. Anahtarları terminal komutuna, uygulama sunucusuna, tarayıcı paketine veya çıktılara koymayın. Özel RPC kullanılıyorsa sadece sunucu veya yerel CLI ortamında tutun. Bu dosyayı Vite projesinin köküne taşımayın. İş bitince test hesaplarını devreden çıkarın.

## Deployment ve kanıt

Komutlar contracts dizininde çalışır. Mevcut deployment için önce `MONAD_V2_CONTRACT` ile `MONAD_V2_DEPLOY_TX` alanlarını doldurun. Araç kayıtlı bir adres varsa yeniden deploy etmez. Sadece adres biliniyorsa kod karşılaştırılır, makbuz kanıtı için işlem hash'i gerekir. Yeni deployment gerekiyorsa ön kontrolde bakiyeyi ve güncel tahmini inceleyin. Eski V1 gas tahminini V2 için kullanmayın.

```sh
node deploy-testnet.mjs
# Yalnızca yeni deployment gerekiyorsa
node deploy-testnet.mjs --broadcast-monad-testnet
# Doğrulanmış kontratla tek tur
node testnet-smoke.mjs --broadcast-monad-testnet
```

Ön kontrol yeni kontrat için yayın öncesinde işlem göndermeden durur. Deployment önce derleme, ABI, pist, ağ ve bakiye kontrolü yapar. İki onaydan sonra finalized blok yüksekliğini, işlem bloğunun hash'ini, hedef adresi, derlenen runtime bytecode'u ve nextId okumasını kontrol eder. Kesinti olursa `.env.deployment-journal-v2` kaydını koruyun. Hash varsa yayın bayrağı olmadan tekrar doğrulayın. Hash yoksa hesabın explorer geçmişini kontrol etmeden tekrar göndermeyin. Haricen dağıtılmış kontratta sourceCommit eşleşen derlemenin kaynak sürümüdür.

Kaynak doğrulaması ayrı bir adımdır. [Monad Foundry rehberine](https://docs.monad.xyz/guides/verify-smart-contract/foundry) göre yalnızca gerçek kontrat adresi doğrulandıktan sonra çalıştırın.

```sh
address=$(node -p "require('./deployments/monad-testnet.json').v2.contractAddress || ''")
test -n "$address" && forge verify-contract "$address" src/RaceRoomV2.sol:RaceRoomV2 \
  --chain 10143 --verifier sourcify --verifier-url https://sourcify-api-monad.blockvision.org/ --watch
```

İki oyunculu script bir createRound, iki commit, iki reveal ve bir resolve gönderir. Her aşamada doğrulanan genel bilgiler `deployments/round-*.json` içine yazılır. Yalnızca verified=true, altı başarılı işlem ve beklenen yerleşim içeren kaydı başarılı tur olarak kullanın. Kesintide önce kayıttaki hash'leri Monadscan üzerinde /tx/ yolunda inceleyin. Tekrar çalıştırmak yeni tur açar. İmzalama ve simülasyon dahil süreler submitStartedAt anından itibaren ölçülür. hashReceivedAt yayın isteğinin dönüşüdür. Finality süresi ilk gözlemi ifade eder. Yerel Anvil kayıtları testnet kanıtı dizinine yazılmaz.

## Geçmiş V1 ölçümleri ve süre kararı

12 Foundry ve 60 Node testi geçti. Lint, build, geliştirme sunucusu, üretimde /health ve /multiplayer başarılı. Dört hesaplı Anvil smoke testi geçti. RaceRoom ABI derleme çıktısıyla aynı. İki oyunculu Anvil karşılaştırmasında her tur altı işlem içerdi. Blok aralığı 1 saniye, iki onay, otomatik imza ve hızlandırılmış aşama geçişleri kullanıldı.

| Anvil | Commit çifti | Reveal çifti | Dahil edilince kalan commit / reveal | Toplam | Ortalama onay | Gas |
|---|---:|---:|---:|---:|---:|---:|
| Paralel | 2,014 sn | 2,017 sn | 18 / 9 sn | 7,943 sn | 1,986 sn | 665.344 |
| Ardışık | 4,001 sn | 4,006 sn | 16 / 7 sn | 12,003 sn | 1,984 sn | 648.316 |

İlk turda A yuva 4, B yedek 14 aldı. Sonraki turda dönen öncelikle A yedek 10, B yuva 4 aldı. Enerjiler 90 ve 80 kaldı. Tur kimliği ve veri değiştiği için gas farkı paralellik kazancı olarak yorumlanamaz. Sunucunun verifyRound, tarayıcının verifyResolved ve JS referans modeli aynı sonucu kabul etti. Tarayıcı eklentisiyle gerçek imza testi bekliyor.

Testnet'te iki latest sorgusu 147/95 ms, iki finalized sorgusu 96/102 ms sürdü. Bunlar salt okuma örnekleridir. Gerçek işlem gecikmesi ölçülmedi. Mevcut süreler 20/10 sn korundu. Commit süresi Created bloğundan itibaren işler. Sunucu ve tarayıcı Created için iki onay ve finality kontrol eder. İlk kilit gecikmesi bu bütçeden düşer. Reveal sırasında +30 sn sınırı hariçtir. Foundry'de iki seri 5 sn onay ikinci reveal'ı kaçırıp turu iptal etti. Manuel onaylar için 60/45 sn ayrı bir prova önerilir. Değişiklik için kontratı yeniden dağıtın, sunucu saatlerini, istemci metnini ve zaman testlerini birlikte güncelleyin.

## İki bilgisayarla demo

1. Derlemede `VITE_MONAD_CONTRACT`, Node çalışma ortamında `MONAD_CONTRACT` aynı doğrulanmış açık adres olmalı. Sunucuda `MONAD_RPC_URL` isteğe bağlıdır. Tarayıcı açık RPC kullanır. Deployment hesabı anahtarları uygulamaya verilmez.
2. Tek Node örneği, HTTPS ve /multiplayer WebSocket desteği kullanın. İki bilgisayarda ayrı test cüzdanları ile 10143 ağını seçin. Aynı Testnet odasına girip kimlik imzası verin. Seçimleri kilitten önce hazırlayın.
3. Ev sahibi createRound onaylar. Created.roundId zincir kimliğidir. Socket roundId bağımsızdır. İkisi de sıfır olabilir. Koltuk dizisini koruyun ve adresleri checksum biçimine dönüştürün. İki bilgisayarda commit ve ardından reveal isteklerini paralel onaylayın.
4. Resolving aşamasında yalnızca bir oyuncu resolve göndersin. Resolved.roundId, status ve layout ile aynı turun seçimlerini ve bakiyelerini karşılaştırın. Tüm aktif oyuncular 15 sn içinde ack gönderdikten sonra geri sayım başlar.
5. Hata halinde yerel moda geçmeyin. Makbuzu tekrar sorgulayın. Zincirde resolve tamamlanıp hash sunucuya iletilemezse yeni resolve göndermeyin.

## Codex 3 için açık noktalar

- `src/race/network.ts` içindeki action ve poll, gönderilmiş commit/reveal hash'ini aşama boyunca saklıyor. Revert kesinleşirse aynı hash tekrar kullanılıyor. Başarısız makbuzu kesinleştirip yalnız ilgili kanıtı temizleyin. Beklemedeki işlem için ikinci imza istemeyin.
- `src/race/view/NetworkRoom.tsx` içindeki LobbyView her katılımcıya Resolve sunuyor. İlk göndericiyi belirleyin, diğerlerine mevcut hash ile doğrulama yolu sağlayın. 20/10 metni sabit.
- `server/race.mjs` içindeki chainAction, zamanları kontrattan alıyor. Sunucu saatini senkron tutun. `server/chain.mjs` verifyRound yanlış roundId için sınıflandırılmamış hata veriyor. Kesin uyuşmazlığı INVALID_PROOF olarak ayırın.
