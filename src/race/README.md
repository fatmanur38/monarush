# Yarış görünümü

`feat/race-view` üzerinde `App` menü görünürlüğünü, `City` mevcut sürüş denetleyicisini ve haritayı yönetir. `Scene.onMove` yalnızca yarış süresince aracın fizik adımından sonra çağrılır. Çıkışta abonelik ve `sivas` katmanı kaldırılır. `RoomClient` araç konumlarını iletmeye devam eder.

## Yerel deneme

İki görünür pencereyi aynı tarayıcı profilinde aynı kökenle aç. Oda oluştur, ikinci pencerede kodla katıl. İki oyuncu da Yarışa hazırlan ve ardından Seçimleri kilitle düğmesine basar. Tek kişilik yarış oda gerektirmez. Arka planda kalan sekmelerde tarayıcı fizik döngüsünü yavaşlatabilir.

`kayseri-sivas-v1` için `sivas.json` metre cinsinden Kayseri merkez çizgisini içerir. Kaynak, projedeki [OpenStreetMap](https://www.openstreetmap.org/copyright) verisidir (ODbL 1.0). `track.ts` 0 başlangıç, 1–6 kapı, 7 finiş ve sıfırdan numaralanmış kutuları üretir. Yuva son eki sürüş yönünde 0 sol, 1 orta, 2 sağdır.

Örnek iki seçim de `{kind:"Mayın",main:"2.2",backup:"4.1"}` olduğunda yerel adaptör oyuncu kimliği sırasıyla 2.2 ve 4.1 verir. İki bakiye de 90 olur. Bu, iki oyunculuk görsel prova için sabit bir örnektir.

## Entegrasyon

- `Menu.tsx` içindeki yerel adaptör üretimini ve `Planner.tsx` içindeki hazır olma, açıklama ve yerleşim akışını birlikte değiştir. Şu an `BroadcastChannel` kullanılır. Oda kodu başka cihazlarda yalnızca mevcut serbest sürüşü bağlar.
- `local.ts` sürüm, olay kimliği, tur ve pist bilgilerini taşır. Yerel model başlangıç zamanını yerleşimle birlikte verir. Gerçek akışta doğrulanmış `race:layout` ve sunucu saatine göre düzeltilmiş `race:start` beklenmeli. Pist özeti, commit/reveal ve makbuz doğrulaması henüz yok.
- `Race.tsx` ilerleme, süre ve sıralamayı yerelde hesaplar. `effects/items.ts` kutu hakemliğini bir sekmeye verir. Sunucuya geçişte kutu, kullanım, hedef, enerji, kopma ve sonuç kararlarını sunucudan al. Yerel mesajlar güvenilir yarış kanıtı değildir.
