# Chaos Engine ve Monad

## Doğrulanan karar

Serbest 3D araç fiziği istemci ve sunucuda. Kontrat, sürüşe uygunluğu önceden kontrol edilmiş küçük kapı grafiği üzerinde yol kalmasını ve tuzak tercihlerini doğrular. Bu, tam 3D geçilebilirlik veya bitiş süresi garantisi vermez. Katılımcılar aynı parkuru kullanır. Oda sahibi seçimlerin ardından haritayı değiştiremez.

Her kapı için en çok üç aday geçiş alanı ve bir sonraki kapıya izinli bağlantılar tanımla. Bunlar görünmez kontrol alanlarıdır, direksiyon şeritlere kilitlenmez. Genişlik, viraj ve araç boyutuna uymayan bağlantıları parkur hazırlanırken çıkar. Başlangıç ve bitişi tuzağa kapat. Küçük grafiği kontrata ver ve sürümünü sabitle. Görsel pist dosyasını da aynı trackHash ile ilişkilendir.

## Kontrat taslağı

- createRound katılımcıları, sabit koltuk sırasını, trackHash, izinli yuvaları, kural sürümünü ve iki son zamanı kilitler. Oyuncuların oda koltuğu ile adresi eşleşir. Oda davet kodunu yayımlama.
- commit yalnızca katılımcıdan bir kez alınır. Özet için Solidity abi.encode ile aynı tip ve sırada chainId, kontrat, roundId, trackHash, oyuncu, tuzak türü, ana ve yedek konum, güçlü rastgele bytes32 salt kullan. Salt ve seçimler açıklamaya kadar cihazda kalır. Tur sonu temizle.
- reveal yalnızca seçim süresi bitince geçerli. Özeti tekrar hesapla. Yanlış konum, tekrar, farklı kullanıcı ve geç açıklamayı reddet. Açıklama yapmayan oyuncu tuzak kuramaz, bu tur yarış dışı kalır. İki kişi kalmazsa iptal. Açıklamayı kasıtlı atlama riski sürer.
- resolve herkes açıkladıktan veya süre dolduktan sonra herkesçe bir kez çağrılabilir. Sonucu olay ve okunabilir durumla yayımla. Yöneticiye yerleşim değiştirme izni verme. Sonuçta oyuncu başına seçim ve kalan enerji bulunur. Sunucu yalnızca doğru ağ, kontrat ve tur için kesinleşmiş sonucu kabul eder.

## Sıralamadan bağımsız çözüm

1. Oyuncu başına ana, yedek, yok seçenekleriyle en fazla 3⁴ = 81 yerleşimi dene. Aynı yuvayı iki kez kullananları ele.
2. Tuzaklı alanları güvenli yol kontrolü için geçici olarak kapalı say. Başlangıçtan erişilebilir bölgeleri her kapıda izinli komşulara aktar, kapalı bölgeleri çıkar. Son kapıya ulaşamayan çözümü ele. Bu muhafazakâr kural buz ve mayınları da kapsar.
3. Önce kabul edilen oyuncu sayısını, sonra ana tercih sayısını en yüksek yap. Eşitlikte sabit koltuk dizisini tur numarası kadar döndür, bu sırada ana > yedek > yok karşılaştır. İşlem sırasını anahtar olarak kullanma. İlk tur ayrıcalığını izleyen turlarda döndür.
4. Sadece kullanılan seçimi ücretlendir. Başta boş pistin geçerliliğini kontrol et. Hiç geçerli çözüm yoksa yarışı başlatma.

Önce saf JS referans testi, sonra aynı örnekleri Solidity testleriyle karşılaştır. viem ile adapter oluştur. Testnet ağ ayarlarını deploy öncesi resmî ağ bilgisinden kontrol et. Gizli anahtarları tarayıcı paketine gömme. Test cüzdanlarını hazırla. Sponsorlu oturum hazır değilse açık onaylı test cüzdanı kullan.

Yerel adapter geliştirme içindir. Yerel çalışıyorsa ekranda YEREL SİMÜLASYON göster. Ağ hatasında otomatik yerel sonuca geçme. Gerçek demo için kontrat adresi, tx bağlantısı, gaz ve bekleme süresini kaydet. Farklı odalar farklı kayıtlara yazar. Paralellik ve maliyet avantajını ölçmeden iddia etme.
