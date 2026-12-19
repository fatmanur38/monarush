# MONARUSH V2 · MKR ve yarış protokolü

## Codex 1 için bağlantı

`src/race/protocol.ts` dosyasından `StrategyV1`, `StrategyPlan`, `Economy` ve `Stock` tiplerini al. Mevcut planın üç alanını koru ve stratejiyi `Network.prepare(true, plan)` çağrısında ver.

```ts
const strategy: StrategyV1 = {
  engine: 1, turbo: 1, tires: 0, armor: 0,
  bombs: 1, nitros: 2, shields: 0,
  trapType: 1, primarySlot: 5, fallbackSlot: 10
};
const { trapType, primarySlot, fallbackSlot } = strategy;
link.prepare(true, { trapType, primarySlot, fallbackSlot, strategy });
```

Sunucu ve tarayıcı ortak doğrulama için `server/strategy.mjs` kullanır. Tüm değerler tamsayıdır. Fazladan alan, eksik alan, üst seviye seçimle çelişki ve limit aşımı reddedilir. Strateji gönderilmezse yalnız tuzak satın alınır. Örnek 50 + 40 + 35 + 2 × 25 + 25 = 200 MKR harcar.

| Alan | Birim MKR | En çok |
|---|---:|---:|
| engine | 50 | 2 |
| turbo | 40 | 2 |
| tires | 30 | 1 |
| armor | 40 | 1 |
| bombs | 35 | 2 |
| nitros | 25 | 3 |
| shields | 30 | 2 |

Tam bir sabotaj seçilir. Mayın 1 için 25, buz 2 için 20, bariyer 3 için 30 MKR ödenir. 3–14 aralığında iki farklı yuva gerekir. Sabotaj bedelini geçerli reveal sırasında satın alma maliyetine dahil ettik. Chaos yerleştiremezse oyuncu yine de ürünü satın almış sayılır. Yalnızca yerleşen tuzaklar 100 yarış enerjisinden tür sırasıyla 10, 15, 20 düşürür.

## Sözleşme ve doğrulama

`RaceRoomV2.sol` ayrı dağıtılır. V1 adresi ve `RaceRoom.abi.json` eski araçlara aittir. V2 için `contracts/adapter.mjs` içindeki `v2Abi`, `commitmentV2` ve `adapter(address, rpc, false, 2)` kullanılır. ABI derlenmiş Foundry çıktısıyla karşılaştırılır. `RULES_VERSION()` değeri 2 olmalıdır. WebSocket zarfı ve değişmeyen Sivas pist dosyasının sürümü 1 kalır.

```solidity
keccak256(abi.encode(block.chainid, address(this), uint8(2), roundId,
                     trackHash, msg.sender, strategy, salt))
```

`strategy` yukarıdaki sırada on uint8 alanlı statik tuple'dır. Salt cihazda rastgele üretilen bytes32 değeridir. Yerel SHA-256 serileştirmesi [protokolde](../server/race-protocol.md) tanımlıdır. Davet kodu veya socket kimliği zincire gönderilmez. Reveal sonrasında seçimler herkese açıktır.

- `createRound(address[])` sabit 2–4 koltuk ve kişi başına 200 MKR tanımlar. Bir adres bir turda tek koltuk alır. Tahsis için ayrı işlem gerekmez.
- `quote(StrategyV1)` maliyeti hesaplar. `commit(uint256,bytes32)` ilk 20 saniyede bir kez yapılır. `reveal(uint256,StrategyV1,bytes32)` sonraki 10 saniyede yalnız kendi koltuğunu borçlandırır.
- `getBudget(id, player)` başlangıç, harcama, kalan ve doğrulanmış stratejiyi döndürür. Açıklamadan önce strateji sıfırdır. Tur bitince kalan tutar yalnız tarihsel bilgi olarak okunur. Başka harcama, devir veya transfer yolu yoktur.
- `getRound` içindeki `strategies` ve `spent` koltuk sırasındadır. `resolve` doğrulanmış tuzakları aynı ChaosEngine'e iletir. Eksik reveal koltuğu sırada kalır ve DNF olur. İki açıklama yoksa iptal edilir.
- Sunucu kesinleşmiş makbuz, tur, pist, cüzdan sırası, fiyat, Chaos çözümü ve olay verisini karşılaştırır. Tarayıcı bağımsız okuma yaparak yerleşim ve bakiyeyi kontrol eder.

## Oyun sırasında

`race:layout.strategies[id]` geçerli seçimleri içerir. Açıklama yapmayanın stratejisi yoktur, kullanılabilir MKR sıfırdır. `mkrBalances[id]` satın alma sonrası artandır. `balances[id]` yarış enerjisidir. Başlangıçta ve değişikliklerde `race:inventory.stock` yayınlanır. Kendi stokunu `link.read().stock` üzerinden oku.

```ts
link.send('use', { itemId: 'loadout:bomb' });
link.send('use', { itemId: 'loadout:shield' });
link.send('use', { itemId: 'nitro' });
```

Her kullanım ayrı kullanıcı eylemidir. Shift mevcut nitro yolunu kullanır. Önce stok, sonra 15 enerji tüketilir. Beş saniye bekleme ortaktır. Kutu eşyası kendi itemId değeriyle çalışır ve satın alınan stoku değiştirmez. Bombanın menzili 20 m'dir. Aktif kalkanın üzerine satın alınmış kalkan harcanmaz. Zırh negatif etkiyi 1500 ms yerine 1125 ms sürdürür. Rövanşta stok ve seçim temizlenir.

Hız artış katsayıları ürün tanımında belirtilmediği için sunucu doğrulamasında motor başına 3 m/s, yalnız nitro açıkken turbo başına 2 m/s pay tanımladık. Temel sınır 500 km/h ve bağlantı sınırı 150 m/s. Hareket kredisi 45 m ile sınırlıdır. Lastik için ek hız payı yoktur. Codex 1 sürüş ve yol tutuş etkilerini bu sınırlarla uyumlu tutmalı. Sunucu tam araç fiziği simülasyonu yapmaz. Bu dal tek kişilik adapter, mağaza, HUD veya tuş atamalarını değiştirmez.

## Prova ve Testnet

Depo kökünde `npm test`, `npm run lint`, `npm run build` çalıştır. Ardından contracts içinde aşağıdaki komutları kullan.

```sh
forge test -vvv
node smoke.mjs
node deploy-testnet.mjs
```

İlk iki adım yereldir. Anvil 31337 üzerinde V1 dört koltuk provaları korunur. V2 ABI kontrolü, 16 fiyat karşılaştırması, iki cüzdanla altı işlem ve bağımsız sunucu/tarayıcı doğrulaması yapılır. Üçüncü komut [Monad Testnet](https://docs.monad.xyz/developer-essentials/testnet) 10143 ön kontrolüdür. Test hesapları bulunmadığı için gerçek dağıtım kaydı yoktur.

Yalnız test MON bulunan iki ayrı test hesabını Git dışındaki 0600 izinli `contracts/.env.testnet` içinde yerel olarak yapılandır. Alanlar `MONAD_TEST_KEY_A` ve `MONAD_TEST_KEY_B`. Anahtarları uygulama ortamına veya VITE değişkenlerine koyma. Önceden dağıtılmış V2 için araçlar `MONAD_V2_CONTRACT` ve `MONAD_V2_DEPLOY_TX` okur. V1 kayıtları manifest kökünde, V2 kanıtları `deployments/monad-testnet.json` içindeki `v2` nesnesindedir. Kesinti halinde `.env.deployment-journal-v2` ve mevcut hash incelenmeden yeniden yayınlama.

Gerçek Testnet işlemleri için açık yayın bayrağı gerekir. Yeni dağıtım tek işlem, iki kişilik tur altı işlemdir.

```sh
node deploy-testnet.mjs --broadcast-monad-testnet
node testnet-smoke.mjs --broadcast-monad-testnet
```

Yalnız doğrulanmış V2 adresini çalışan uygulamadaki `MONAD_CONTRACT` ve derlemede `VITE_MONAD_CONTRACT` alanlarına birlikte tanımla. Güncel sunucu ile istemciyi birlikte yayınla. `round-v2-*.json` kaydında altı başarılı işlem ve verified=true kontrol et. 20/10 saniyelik aşamalar gerçek cüzdan onaylarında gecikmeye duyarlıdır.
