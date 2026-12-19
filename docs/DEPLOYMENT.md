# MONARUSH · İnternet üzerinden yarış

Vercel tarayıcı paketini sunar. Oda belleği, yarış hakemliği ve araç konumları tek bir Render Web Service üzerinde çalışır. Yerel simülasyon seçeneği de internet üzerinden aynı Node sunucusunu kullanır. Yalnızca tuzak çözümü için zincir gerekmez. Monad Testnet ayrı moddur.

## Render

1. [Render panelinde](https://dashboard.render.com/) mevcut MONARUSH servisini ara. Mevcut servis için Settings → Build & Deploy → Branch alanında `main` seçin. Değişikliği kaydedip Events ekranında yayınlanan commit’i GitHub’daki `main` ile karşılaştırın. Yoksa **New → Blueprint** üzerinden GitHub deposu `fatmanur38/monarush`, dal `main` ve kökteki `render.yaml` dosyasını seç. Özel depoya okuma izni gerekebilir. Planın **Free** ve servis sayısının bir olduğunu kontrol et.
2. Elle kurulumda **Web Service** ve Node kullan. Kök dizin depo köküdür. Build komutu `npm ci --include=dev && npm --prefix contracts ci && npm run build`, başlangıç komutu `npm start`, sağlık yolu `/health`. `NODE_VERSION=22.23.5`. Render'ın verdiği PORT üzerinden hem HTTP hem WebSocket çalışır.
3. Runtime ayarı `ALLOWED_ORIGINS=https://monarush.vercel.app`. Bu adres Vercel production alias'ıdır. Başka bir önizleme veya yerel istemciye gerçekten ihtiyaç varsa tam origin'i virgülle ekle. Yol, joker karakter veya tüm Vercel alan adlarına izin verme. Same-origin otomatik çalışır. Değişiklikten sonra servisi yeniden başlat.
4. Render'da `VITE_MULTIPLAYER_URL` boş kalsın. İki oyuncu doğrudan aynı Render HTTPS adresini açarak da yarışabilir. `/health` yanıtında HTTP 200 ve `{"ok":true}` kontrol et. Servis uyuyorsa ilk bağlantı yaklaşık bir dakika sürebilir. Demo öncesi [ücretsiz servis davranışını](https://render.com/docs/free) dikkate al.

## Vercel

1. [monarush projesinde](https://vercel.com/fatmanurs-projects/monarush) Production kapsamında `VITE_MULTIPLAYER_URL` değerini ayarla. Render panelindeki gerçek HTTPS servis adresinde `https://` kısmını `wss://` yapıp sonuna `/multiplayer` ekle. Adres bir kullanıcı bilgisi, sorgu veya fragment içeremez.
2. `main` commit'inden yeniden derle. Eski statik yüklemenin tekrar yayımlanması yeni ayarı uygulamaz. Git bağlantısı varsa production dalını kontrol et. CLI ile temiz bir çalışma dizininde `vercel link --project monarush` ve `vercel deploy --prod` kullanılabilir. Kök `vercel.json` bağımlılıkları iki dizinde kurar ve Vite çıktısı `dist` dizinini sunar. Vercel'de Node 22.x seç. VITE_ değerleri herkese açıktır.
3. İki bilgisayarda aynı production adresini aç. Network → WS altında isteğin Render'a gittiğini ve **101 Switching Protocols** aldığını kontrol et. Vercel'in kendi `/multiplayer` yoluna giden istek eski veya yanlış derlemeyi gösterir. Render'da 403 varsa tarayıcının gönderdiği Origin ile izin listesini karşılaştır.

## Yerel ve Testnet ayarları

[Üç kontratın dağıtım sırası ve ortam eşleştirmeleri](MONAD-LAUNCH.md)

Yerelde `nvm use`, `npm ci --include=dev`, `npm --prefix contracts ci`, `npm run dev -- --host 0.0.0.0`. Aynı ağdaki iki tarayıcı da aynı bilgisayarın LAN adresini ve Vite portunu açmalı. Ayrı bir sunucu yoksa URL değişkenini boş bırak. Vite geliştirme sunucusunda ALLOWED_ORIGINS gerekiyorsa süreç ortamında tanımla.

Monad Testnet için derlemede Vercel'e `VITE_MONAD_CONTRACT`, Render çalışma ortamına `MONAD_CONTRACT` olarak aynı doğrulanmış açık adresi gir. Render'dan arayüz de sunulacaksa orada da derleme değişkenini ayarla. İsteğe bağlı `MONAD_RPC_URL` sadece sunucuda kalır. Özel anahtar ve servis sırlarını tarayıcıya verme. Testnet hatasında otomatik mod geçişi yapılmaz.

## Kabul kontrolü

İki bağımsız tarayıcıda Yerel Simülasyon seç. Birinde oda oluştur, diğerinde sekiz haneli kodla katıl. İki farklı seçim kilitle, ev sahibi yarışı başlatsın. Yerleşim ve geri sayımın eşleştiğini, araçların göründüğünü, kutuda tek kazananı, F ve Shift etkilerini, sıralı kapıları, sonuçları ve rövanşı kontrol et. Yarış sırasında bağlantı kaybı DNF'dir. Tekrar giriş yeni koltuk oluşturacağı için otomatik yapılmaz. Sunucu yeniden başlarsa bellek içindeki odalar kaybolur.
