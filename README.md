# Billix — İşletme Finans Yönetimi

Billix, işletmelerin gelir, gider ve net sonuçlarını takip etmesi için hazırlanmış mobil uyumlu bir finans panelidir.

## Özellikler
- E-posta/şifre ile hesap oluşturma ve giriş
- Kullanıcıya özel, birden fazla işletme
- Gelir ve gider kalemleri; isim, birim ve birim fiyat
- Miktar × birim fiyat otomatik toplam hesabı
- İşlem geçmişi, düzenleme ve silme
- Günlük, aylık, yıllık ve tüm zamanlar özetleri
- Aylık grafikler ve en yüksek gelir/gider kalemleri
- Supabase Row Level Security ile kullanıcılar arası veri izolasyonu
- Telefon, tablet ve masaüstüne uyumlu arayüz

## 1. Supabase kurulumu
1. https://supabase.com üzerinden bir proje oluştur.
2. Supabase Dashboard > SQL Editor > New query bölümünü aç.
3. Bu depodaki `supabase-schema.sql` dosyasının tamamını yapıştırıp çalıştır.
4. Project Settings > API bölümünden Project URL ve anon/publishable key değerini al.
5. Siteyi açıp ilk kurulum ekranına bu iki değeri gir.
6. E-posta ve şifre ile hesap oluştur. E-posta doğrulaması açıksa gelen bağlantıyı onayla.

**Güvenlik:** Siteye asla `service_role` anahtarı koyma. Yalnızca public anon/publishable key kullan. Tablolarda RLS açıktır; kullanıcılar yalnızca sahibi oldukları işletmenin kayıtlarına erişebilir.

## 2. Vercel yayını
1. https://vercel.com/new adresinden GitHub ile giriş yap.
2. `boxtvpro2112/Billix` deposunu seç.
3. Framework Preset: Other. Build Command boş, Output Directory `.` olabilir.
4. Deploy et. Proje statik dosyalardan oluşur, derleme gerektirmez.

## 3. Kullanım
1. İlk açılışta Supabase URL ve public key bilgilerini kaydet.
2. Hesap oluştur ve giriş yap.
3. İşletme ekle.
4. Ürün ve kalemler bölümünde örneğin “Ürün A” gelir kalemini 200 TL/adet olarak tanımla.
5. Yeni işlemde kalemi seçip miktarı 2 gir. Tutar 400 TL olur.
6. Kira, elektrik, internet gibi sabit giderleri gider kalemi olarak tanımla ve ilgili fatura dönemi için bir işlem gir. Sistem kendiliğinden tekrar eden kayıt oluşturmaz; böylece mükerrer gider oluşmaz.

Kalemin birim fiyatını değiştirmek yalnızca yeni işlemleri etkiler. Eski işlemler kendi birim fiyatını ve toplamını saklar.

## Dosyalar
- `index.html` — arayüz
- `styles.css` — responsive tasarım
- `app.js` — uygulama ve Supabase bağlantısı
- `supabase-schema.sql` — tablolar ve RLS politikaları
