# Oyun, pist ve arayüz

## Ekran akışı

1. Ana menüde MONARUSH, kullanıcı adı, Oda kur, Kodla katıl ve mevcut Serbest sürüş. Koyu arka plan, mor yüzeyler, turuncu aksiyonlar ve beyaz yüksek kontrastlı yazı. Haritayı kapatma.
2. Ev sahibi Sivas Bulvarı çevresinde sürülebilir başlangıç, ara noktalar ve bitiş seçer. İlk çalışan sürüm için elle sürülerek doğrulanmış tek kısa parkur kullan. Ardından yalnızca birbirine bağlı doğrulanmış noktaları seçime aç. Harita döşemesi yüklü değilse tekrar dene. Düz çizgiyle binaları kesen sahte rota üretme.
3. Lobi kodu ve kopyalama, katılanlar, hazır durumu ve pist önizlemesi. İlk hedef iki tarayıcı, toplam 2–10 oyuncu (Monad Testnet 2–4). Hazır olmayan varsa bekle. Ev sahibi başlattığında katılımcılar ve pist kilitlenir.
4. Gizli plan ekranında ana ve farklı yedek yuva, tuzak türü, enerji bakiyesi ve sayaç. Diğer oyuncuların yalnızca hazır durumunu göster. Onaydan sonra seçim değişmez. 20 sn seçim ve 10 sn açıklama ilk deneme değerleri. Açıklama otomatik.
5. Kontrat sonucunda yerleşim ve kalan enerji görünür. Tüm istemciler aynı pist sürümünü doğrulayınca 3-2-1. Yarışta süre, sıradaki kapı, sıra, enerji, eşya, yön oku ve son etki gösterilir. Temiz HUD, kısa animasyon, renk dışında simge ve metin kullan.
6. Bitiş için sırayla tüm kapılardan geç. İlk geçerli bitiren kazanır. Sıralama, süre, kullanılan ekipman ve Rövanş görünür. Rövanş yeni roundId üretir, önceki turdan eşya veya tuzak taşıma.

## İlk denge değerleri

Serbest direksiyon ve mevcut WASD/oklar, Space drift, C arka bakış, Q/E yan bakış korunur. F kutu eşyası, Shift enerjiyle nitro. Önce mevcut tuş çakışmalarını tara. R yarışta son geçerli kapıya döndürür, ileri taşımaz. Gezi, konum atlama ve Street View yarışta kapalı.

100 enerjiyle başla. Her oyuncu tek tuzak türü ve iki olası konum seçer. Kabul edilen mayın 10, buz 15, bariyer 20 tüketir. Reddedilen tuzağa ücret yok. Mayın kısa yavaşlama, buz geçici kayma, bariyer daraltma uygular. Kendi tuzağın seni de etkiler. Nitro 15 enerji, 2 saniye, 5 saniye bekleme. Sunucu süreleri ve bakiyeyi kontrol eder. Bu değerler test sonrası değişebilir.

Kontrol noktaları arasında görünür ekipman kutuları zorunlu. Bir eşya taşı. Kutu sunucuda tek sefer alınır, 8 sn sonra geri gelir. Sunucu bomba, kalkan veya ücretsiz nitro verir. İlk geçerli talep kazanır. Bomba belirli yarıçapta kısa hız kaybı uygular, kalkan tek darbeyi emer. Aynı olay iki kere işlenmez. F tuşu eşyayı tüketir. Görsel efektler kamera kontrolünü kesmez. Ücretli avantaj yok.

## Pistini çiz

Menüdeki **Pist** satırı Kayseri merkez haritasını açar. İlk dokunuş başlangıcı, sonrakiler ara noktaları ve finişi koyar. Pist, aradaki yolları kendisi izler (250 m – 3 km). Hızlı yarışta oda kuranın pisti herkese gider, tek kişilik yarışta da kullanılır ve tarayıcıda saklanır. Yoldaki mavi oklar rotayı gösterir. Monad Testnet yarışları kontrata yazılı hazır pistte kalır.
