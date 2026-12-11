# Yeşiltaş ERP v64

1. Supabase veritabanı yedeğini alın. Önce test ortamında deneyin.
2. Supabase SQL Editor > New query: `supabase-v64-repair-parts.sql` içeriğini çalıştırın. SQL mevcut kayıtları topluca değiştirmez. Hata varsa durun.
3. GitHub `ysfemretas-rgb/yesiltas-erp` main dalına ZIP içindeki dosyaları aynı yollarla yükleyin. Vercel dağıtımını kontrol edin. Eski açık v63 sekmelerini kapatıp yenileyin.
4. Test: 500 TL işçilik, 300 TL parça, 50 TL iskonto, 200 TL ödeme => net 750 TL, kalan 550 TL. Parça çıkarılınca net 450 TL, kalan 250 TL. Envanter adedini kontrol edin. 0 TL ücret, yetersiz stok, iki cihazdan aynı son stok, barkod arama, eski parça ve servis silme senaryolarını test edin.

Eski parçalarda satış fiyatı yoksa fiyat tahmin edilmez; çıkarma öncesi uyarı gösterilir, ücret elle düzenlenir. Yeni parçalarda satış fiyatı JSON içinde saklanır. Stok ve servis kaydı aynı SQL işlemi içindedir; kasa işlemleri bu sürümde ayrı kalır. Eski v63'te yanlış düşmüş stoklar otomatik onarılmaz. Node 22.15+ ile `npm test` çalıştırın. Canlı SQL ve Vercel derlemesi bu paketin hazırlanmasında doğrulanmamıştır. Geri dönüş gerekirse önceki Git commit'ini dağıtın; SQL fonksiyonu eski sürüm tarafından çağrılmaz. Yeni parçaların fiyat verileri korunur.
