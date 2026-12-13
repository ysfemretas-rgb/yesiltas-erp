# v65.1 ön doğrulama paketi
Yalnızca v65 üzerine uygulanır. Önce ayrı Supabase test projesi ve Vercel preview ortamında doğrulayın. Canlı kurulum önerilmez: SQL gerçek PostgreSQL üzerinde, Next.js tam derleme ve tarayıcı etkileşimi henüz denenmedi.
1. Güncel yedek alın; mevcut test satışlarının hareketlerini ayrıca kaydedin.
2. Test Supabase SQL Editor'da supabase-v65.1-sale-cancel.sql çalıştırın. Hata varsa devam etmeyin.
3. ZIP içindeki app, components, lib, public klasörlerini aynı yollarla proje köküne kopyalayın. GitHub Desktop değişikliklerini kontrol edin, commit/push yapın (önce test dalı). Vercel preview derlemesini kontrol edin.
4. V651-TEST-PROMPT.txt ile test edin.
Kapsam: 19 mevcut dosyada tarayıcı confirm/prompt/alert dönüşümü, ortak DOM dialog, v65 kaynaklı basit satışlar için atomik iptal. Eski satış, taksit, önceki iade, sonradan tahsilat veya uyuşmayan hareket varsa iptal güvenlik nedeniyle reddedilir. Kalıcı silme, kısmi iade, tahsilat ve alış silme henüz atomik hale getirilmedi. YTS-0016 daha önce iptal edilmiş olabilir; yeniden iptal etmeyin. Otomatik veri temizliği yok. İşletim sistemi yazdırma/dosya seçme pencereleri kapsam dışıdır.
Kontrol: 22 TS/TSX dosyası transpile, 0 sözdizimi tanısı; ortak dialog strict TypeScript kontrolü başarılı; mevcut 84/84 test başarılı. Bunlar yeni SQL veya gerçek DOM davranışını doğrulamaz.
