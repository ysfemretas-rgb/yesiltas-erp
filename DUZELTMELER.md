# Güncel paket — v2 paketinin üzerine kopyalanır (önceki tüm ara paketleri kapsar)

## 1) Supabase SQL Editor'de sırayla çalıştırın (her biri bir kez)
1. `supabase-fixes-v2-migration.sql` (v2 paketinde)
2. `supabase-fixes-v3-migration.sql`
3. `supabase-fixes-v4-migration.sql`
4. `supabase-fixes-v5-migration.sql`
5. `supabase-fixes-v5-security.sql` — önerilir (eski not; v6 ile birlikte aşağıya bakın). Bir güvenlik açığını kapatır: her kullanıcı kendi rolünü "Yönetici" yapabiliyordu. Personel tablosu ve firma ayarlarını sadece Yönetici'ye açar; kasa kayıtlarını düzenlemeyi Yönetici/Muhasebe/Kasiyer'e bırakır. Sorun olursa dosyanın altındaki "GERİ ALMA" bölümünü çalıştırın.

## 2) Kodu yükleyin
`package.json` değişti (karekod paketi). Vercel kendiliğinden kurar; bilgisayarda çalıştırıyorsanız `npm install`.

## Yeni satış özellikleri (Satışlar > Yeni Satış)
- **Çoklu ödeme:** ödeme şeklinden "🔀 Çoklu Ödeme" seçin; nakit/kart/havale tutarlarını girin. Eksik kalan borç olur.
- **Taksitli satış:** "📅 Taksitli" seçin; peşinat, taksit sayısı ve ilk vade tarihini girin, plan önizlenir (aylık eşit, faizsiz). Taksit ödemesi almak için Müşteriler > Borç > Tahsil Et; ödeme en eski taksitten başlayarak dağıtılır. Vadesi 3 gün içinde ya da geçmiş taksitler "Bugün" sayfasında WhatsApp hatırlatması olarak çıkar.
- **Takas:** "🔄 Takas" bölümüne cihaz adı ve değer girin; değer ödemeden düşer, cihaz "İkinci El" olarak stoğa girer. Kasaya sadece fiilen alınan para yazılır.
- **IMEI:** sepetteki her ürüne IMEI/seri no yazılabilir; detay ve fişte görünür.
- **Kısmi iade:** satış kartı (🔍 ile veya karekodla açılan detay penceresi) > "Kısmi Ürün İadesi". Nakit iade veya bakiyeye mahsup seçilir; stok geri eklenir, kasa ve borç düzelir.
- Taksitli, takaslı veya iade yapılmış satışlar düzenlenemez (iptal edip yeniden oluşturun). Çünkü ödeme geçmişi bozulmasın.

## Müşteri
- **Doğum tarihi** alanı; doğum günü olan müşteriler "Bugün" sayfasında WhatsApp mesajı olarak listelenir.
- **Birleştir** (sadece Yönetici): mükerrer müşterinin tüm satış, tamir, borç ve diğer kayıtlarını seçtiğiniz müşteriye taşır, eski kaydı siler.

## Tamir
- **Müşteri imzası** (parmakla). İmza küçük bir resim olarak doğrudan tamir kaydına yazılır; hiçbir dosya yüklenmez. Teslim belgesinde "Teslim Eden (Müşteri)" alanında basılır. (Fotoğraf yükleme eklenmedi.)

## Envanter
- **Cihaz Alımı:** müşteriden ikinci el cihaz alırken satıcı bilgisi, IMEI, durum ve tutar girilir; alım belgesi yazdırılır, ödeme kasaya gider yazılır, cihaz istenirse stoğa eklenir. T.C. kimlik no sadece belgeye basılır, veritabanına kaydedilmez.

## Bildirimler
- Her bildirimin yanında ✕ ile tek tek, üstte "Hepsini sil" ile toplu silme. Silinen bildirim, sorun çözülene kadar geri gelmez; sorun çözülüp tekrar oluşursa yeniden bildirilir. Bu cihazda saklanır.

## Yedekleme (Ayarlar > Yedekleme)
- Yeni indirilen yedekler **geri yüklenebilir** ("Yedekten Geri Yükle", sadece Yönetici). Kayıtlar ID'ye göre eklenir/güncellenir, silme yapılmaz. Eski sürümden indirilmiş yedekler geri yüklenemez; önce yeni bir yedek indirin.

## Çevrimdışı
- İnternet yokken uygulama anlaşılır bir "bağlantı yok" sayfası gösterir ve dosyalar daha hızlı açılır. Veri girişi/okuma için internet gerekir. (Sadece https adresinde çalışır.)

## Resmi belge tasarımı ve logo
- Satış belgesi, cihaz teslim belgesi, ikinci el alım belgesi ve gün sonu raporu aynı resmi antetli tasarımı kullanır: logo + firma adı/adres/telefon/e-posta/vergi no, başlık şeridi, tablolar, toplam kutusu, imza alanları ve alt bilgi. Satış belgesi "bilgilendirme amaçlıdır, fatura/yazar kasa fişi yerine geçmez" notunu taşır.
- Barkod etiketleri (ürün, müşteri, satış, tamir) üstte logo ve firma adı şeridi, ortada ürün/kayıt adı, barkod, kod yazısı ve (kayıt etiketlerinde) karekod içerir.
- Logo, projenizdeki `public/logo-512x512.png` dosyasıdır (ilk zipte var, yeniden yüklemenize gerek yok).
- **Önemli:** Belgelerdeki firma bilgileri Ayarlar > Firma Bilgileri'nden gelir. Orada hâlâ örnek değerler (İstanbul/Kadıköy adresi, örnek IBAN ve vergi no) duruyorsa belgelerde gizlenir; gerçek adres, telefon, vergi no ve IBAN'ınızı girip Kaydet'e basın.

## Telefon (mobil) düzeltmeleri ve son eklemeler
- **Sarf Malzemeler:** ürün satırındaki düzenleme butonları telefonda alt alta/sarılarak sığar; "Canlı Döviz Kurları" kutusu sayfadan kaldırıldı.
- **Sarf Malzemeler > Fiyat İste:** stok azalan malzeme için tedarikçiye WhatsApp ile fiyat/teklif isteme (satırdaki "Fiyat İste" butonu, kritik stok uyarısındaki WhatsApp simgesi ve üstteki toplu "Fiyat İste" penceresi). Tedarikçi telefonu Tedarikçiler sayfasında kayıtlıysa mesaj ona açılır; değilse WhatsApp'ta kişiyi siz seçersiniz.
- **Finans:** başlık ve butonlar (Gün Sonu, Excel, Yeni İşlem) telefonda sığmayınca alt satıra geçer.
- Satışlar, Teknik Servis başlık butonları ve Envanter ürün satırı da telefonda sığacak şekilde düzenlendi (bilgisayarda görünüm aynı).
- **Müşteri seçimi (Satış, Garanti, Randevu, Teknik Servis):** kutuya yazarak arama (ad, telefon, müşteri kodu) YA DA kutuya dokununca / yandaki oka basınca tüm müşteri listesi açılır, oradan doğrudan seçilir. Teknik Servis'te listenin başında "Yeni Müşteri Ekle" vardır. Garantide seçilen müşterinin adı ve telefonu otomatik dolar.

## v6 — Dış denetim sonrası düzeltmeler (iki bağımsız rapor kodla karşılaştırılıp doğrulananlar)
**SQL:** Çalıştırma sırasına `supabase-fixes-v6-migration.sql` (ZORUNLU) ve isteğe bağlı `supabase-fixes-v6-security.sql` eklendi. Tüm sıra için `MIGRATION-SIRASI.md`.
- **Rol yükseltme koruması artık zorunlu pakette:** kullanıcılar kendi rolünü "Yönetici" yapamaz.
- **QR durum sayfası:** müşteri adı "Ahmet Y." biçiminde, telefon son 2 hane, IMEI son 4 hane gösterilir; iç notlar, müşteri kodu, indirim ve ödeme türü gizlenir.
- **Denetim kaydı, stok hareketi, tedarikçi ödemesi, cihaz alım belgesi:** personel ekleyip okuyabilir; değiştirme/silme sadece Yönetici.
- **Ürün resimleri deposu:** yalnızca resim dosyası, en fazla 5 MB; güncelleme/silme sadece Yönetici.
- **Cihaz alım belgesi:** T.C. kimlik no kolonu veritabanından kaldırıldı; belge numarası benzersiz; ürün bağlantısı doğrulanır.
- **Pasif kullanıcı:** uygulama açılırken hemen kontrol edilir (isteğe bağlı SQL ile veritabanı seviyesinde de engellenir).

**Kod:**
- **Satış önce stoğu veritabanında KATI kontrolle ayırır:** yetersizse satış reddedilir; kayıt oluşmazsa stok geri verilir. İki kişi aynı son ürünü satamaz.
- **Yarım kalan adımlar artık sessiz değil:** satış/iptal/iade/düzenleme/silme sırasında borç, takas stoğu, kasa veya stok adımı başarısız olursa hangisinin tamamlanamadığı ekranda yazılır.
- **Kasa geçmişi korunur:** satış iptalinde kasa kayıtları silinmez, ters kayıt yazılır. Satış düzenlemede de eski kayıtlar silinmez, fark "düzeltme" kaydı olarak yazılır (silme yetkisi olmayan personelde gelirin ikiye katlanması engellendi).
- **Stok fonksiyonu** artık yalnızca "fonksiyon yok" durumunda eski yönteme düşer; diğer hatalar yukarı iletilir.
- **Döviz kuru alınamazsa** üst çubukta "--" görünür ve dövizli ürün kaydı/fiyat güncellemesi engellenir (eski sabit kur kullanılmaz).
- **Bildirimler:** veriler tek turda çekilir; silinen bildirimlerin işareti ancak tüm veriler alınabildiyse temizlenir.
- **Sayfalama:** kayıtlar aynı tarihli olsa bile atlanmaz/tekrarlanmaz; 200.000 sınırında sessizce kesmek yerine hata verir.
- **Eski veri aktarımı:** başarısız olursa işaret yazılmaz, bir sonraki açılışta tekrar denenir.
- Para hesapları (`lib/money.ts`) için otomatik testler eklendi: `npm test` (Node 22.6+). 10 test geçti.
- Mobilde üst çubuktaki dokunma alanları büyütüldü (bilgisayarda aynı).
- `.env.example` eklendi.

**Yapılmayanlar (bilerek):** satış/iptal/iade akışının tek bir veritabanı işlemine (RPC) taşınması; satış, borç ve stok tablolarında izin bazlı ince yazma politikaları; `package-lock.json` (kurulum yapılan makinede `npm install` sonrası oluşur, GitHub'a ekleyin). Gerekçe ve öneri raporda.

## v7 — Paket A (güven) + Paket B (para, ortaklar cari hariç)
**SQL:** `supabase-fixes-v7-migration.sql` çalıştırın (v6'dan sonra).

**Paket A — güven**
- **Finans > 🔎 Mutabakat:** satış, tamir, ikinci el alım, stok ve taksit kayıtlarını kasa ile karşılaştırıp uyuşmayanları listeler (kasada karşılığı olmayan satış, iptal edilmiş ama kasası sıfırlanmamış satış, tamirde çift gelir, alım belgesinin gideri yok, stok alınan adetten fazla, aynı IMEI iki kez stokta, taksit planı ile kalan borç uyuşmuyor). "Düzelt" eski kayıtları silmez; fark kadar düzeltme kaydı ekler. Excel'e aktarılabilir. Eski sürümlerden kalan kayıtlarda fark çıkması normaldir.
- **IMEI:** Envanter ürün formlarında IMEI alanı. Aynı IMEI ikinci kez stoğa girilemez (ürün ekleme/düzenleme, ikinci el alım ve takas). 15 haneli IMEI'yi 🔍 aramasına yazın/okutun: cihazın alışı, stok kaydı, tamirleri, satışı ve "bu cihazdan kâr" tek ekranda görünür.
- **Değişiklik kaydı (eski → yeni):** satış düzenleme/iptal/iade, ürün fiyat/stok/tedarikçi değişikliği, kasa kaydı düzenleme/silme artık "kim, neyi, neden, eski → yeni" olarak aktivite kaydına yazılır. Satış iptalinde isteğe bağlı iptal nedeni sorulur.
- **Müşteri risk uyarısı:** satışta müşteri seçilince açık borcu ve en eski borcun yaşı gösterilir; vadesi 30 günü geçmiş borcu olana yeni borç eklenecekse onay istenir.
- **Minimum kâr / maliyet altı satış:** Ayarlar'da "Minimum Kâr Oranı (%)". Satış bu oranın ya da maliyetin altındaysa sadece Yönetici onaylayabilir; onaylanan satış kayda geçer.

**Paket B — para**
- **Gerçek kâr:** satışta "ek maliyet" (kargo vb.) ve Ayarlar'da "Kredi Kartı Komisyonu (%)" (kartla alınan tutardan otomatik). Satış detayında maliyet, ek maliyet ve gerçek kâr; Raporlar'da "💎 Gerçek Kâr" kartı (satış kârı + tamir kârı, parça maliyeti dahil). Ek maliyetler sadece kâr hesabındadır, kasaya yazılmaz.
- **Finans > 💵 Kasa Sayımı:** açılış ve kapanış sayımı. Beklenen nakit = açılış + günün net kasa hareketi - kart/havale ile alınanlar (bugünkü satışlardan otomatik, elle düzeltilebilir). Fark varsa açıklama zorunlu; sayım tutanağı yazdırılabilir.
- **Finans > 📅 Ödeme Takvimi:** kira, fatura, vergi, tedarikçi vb. ödemeler (aylık tekrar seçeneğiyle). "Ödendi" tutarı kasaya gider yazar ve bir sonraki ayı açar. Beklenen taksit tahsilatları aynı ekranda; 30 günlük çıkış/giriş özeti. Gecikmiş veya 3 gün içinde vadesi gelen ödemeler bildirimlere düşer.
- Otomatik testler 21'e çıktı (`npm test`).

**Bu pakette yapılmadı:** Ortaklar arası cari hesap (isteğiniz üzerine).

## v8 — Paket C: Servis iş akışı
**SQL:** `supabase-fixes-v8-migration.sql` çalıştırın (v7'den sonra).
- **📋 Pano (Teknik Servis üst butonu):** tamirler aşamalara göre sütunlarda: Teslim Alındı → Teşhis Edildi → Müşteri Onayı Bekliyor → Parça Bekliyor → Tamirde → Kalite Kontrolde → Teslime Hazır → Teslim Edildi. Karta dokununca kayıt açılır, "→" ile sonraki aşamaya geçilir. Telefonda yatay kaydırılır. Geciken teslimler kırmızı görünür. Teslim edilenlerden son 14 gün gösterilir.
- **Aşama ve eski durum birlikte çalışır:** her aşama eski üç durumdan (Bekliyor / Devam Ediyor / Tamamlandı) birine karşılık gelir; rapor, bildirim ve WhatsApp mesajları aynen çalışır. Eski kayıtlar durumundan türetilen aşamayla görünür. Aşama değişiklikleri aktivite kaydına yazılır.
- **Tahmini teslim tarihi:** Yeni Tamir ve Düzenle ekranında tarih alanı; tamir kartında ve panoda görünür; tarihi geçen veya bugün/yarın olan teslimler bildirim olarak çıkar; Excel'e de yazılır.
- **Kalite kontrol listesi (Düzenle ekranı):** ekran/dokunmatik, kameralar, hoparlör-mikrofon, şarj, bağlantılar, tuşlar, yüz/parmak izi, pil, temizlik. İşaretler anında kaydedilir (kim, ne zaman). Liste tamamlanmadan "Teslime Hazır/Teslim Edildi" aşamasına geçilirse uyarı çıkar (engellemez).
- **Müşteri onaylı teklif (Düzenle ekranı):** tutar ve teşhis notu girilir → "Teklifi Kaydet" → WhatsApp ile gönder veya resmi "Tamir Teklif Formu" yazdır (kabul/ret kutuları ve imza alanı). Müşteri yanıtına göre "Müşteri Onayladı / Reddetti" kaydedilir (kim, ne zaman). Onayda ücret teklif tutarından farklıysa güncellensin mi diye sorulur ve tamir aşamasına geçilir.
- Otomatik testler 26'ya çıktı (`npm test`).

## v9 — Teknik servis notları (sayfa sayfa düzeltmeler, 1. tur)
- **Sayaç kutuları tıklanabilir:** Toplam Tamir, Bekleyen, Devam Eden, Biten, Toplam Gelir, Bekleyen Tahsilat (ve varsa Fazla Ödeme) kutularına basınca o kutudaki tamirlerin listesi açılır; bir satıra basınca tamir kaydı açılır.
- **Yeni "Biten" kutusu:** biten tamir sayısı ve listesi.
- **Aramada barkod:** Tamir arama kutusunun sağında 📷 barkod/karekod okut butonu; kutuya tamir kodu (YTT-), müşteri kodu, IMEI de yazılabilir (arama artık bunları da bulur). Barkod okuyucuyla okutunca (Enter) doğrudan kayıt açılır: tamir kodu/IMEI/karekod -> tamir kaydı; müşteri kodu (YTM-) -> o müşterinin tamirleri listelenir; satış (YTS-) veya ürün (YTE-) kodu -> ilgili sayfada açılır.
- **WhatsApp:** Tüm sayfalarda WhatsApp artık telefonda doğrudan uygulamaya geçer (eskiden uygulama içi tarayıcıda açılıp dönüşte bembeyaz sayfada kalıyordu). iPhone'da hiçbir web sayfası açılmaz (yedek web bağlantısı kaldırıldı, çünkü iPhone'un onay penceresi açıkken devreye girip aynı beyaz sayfayı açıyordu). İlk açılışta iPhone "WhatsApp'ta aç?" diye sorabilir, "Aç" deyin.
- **Kaldığınız yerden devam:** Telefonda uygulama kapanıp yeniden açılırsa (WhatsApp'a gidip dönünce iOS sayfayı yenileyebilir) en başa değil, en son bulunduğunuz sayfaya dönülür (6 saat içinde ve oturumun ilk açılışında).

## v10 — Tüm sayfalarda tıklanabilir sayaç kutuları
Üstteki sayı kutularına basınca, o sayının hangi kayıtlardan oluştuğunu gösteren liste penceresi açılır (10'dan fazla kayıtta pencerede arama kutusu çıkar; satıra basınca ilgili kayıt açılır):
- **Satışlar:** Toplam Satış, Bugün, Toplam Gelir, Bekleyen Tahsilat
- **Müşteriler:** Toplam, Aktif, Borçlu (en çok borçludan), Toplam Borç, Fazla Ödeme
- **Envanter:** Toplam Ürün, Kritik Stok, Toplam Maliyet / Satış Değeri / Tahmini Kâr (ürün bazında döküm)
- **Tedarikçiler:** Toplam, Aktif, Toplam Sipariş, Borcumuz, Alacağımız, Kategori
- **Finans:** Toplam Gelir, Toplam Gider, Net Bakiye (kasa kayıtları listesi)
- **Garantiler:** Toplam, Aktif, Bitmek Üzere, Süresi Dolmuş
- **Randevular:** Bekleyen, Bugün, Geçmiş, Toplam
- **Görevler:** Bekliyor, Devam Ediyor, Tamamlandı
- **Personel:** Toplam, Aktif, İzinde, Pasif, Aylık Maaş Gideri
- **Sarf Malzemeler:** Toplam, Kritik Stok, Toplam Değer, Kategori Sayısı
- **Demirbaşlar:** Toplam Kalem, Toplam Değer
- **Raporlar:** Toplam Gelir, Toplam Gider, Net Kâr, Toplam İşlem (seçili dönem)
- Teknik Servis kutuları önceden yapılmıştı; Ana Sayfa kutuları zaten ilgili sayfayı açar.

## v11 — Envanter: ürün türü / marka / model seçici ve net tedarikçi mesajı
- **⚡ Hızlı Ürün Seçimi (Yeni Stok Ürünü ekranı):** Önce **tür** seçilir (Telefon Sıfır/İkinci El, Kılıf, Ekran Koruyucu, Şarj Aleti, Kulaklık, Yedek Parça – Ekran/Batarya/Kamera/Şarj Soketi/…, Tamir Aleti vb.), modele özel türlerde **marka** ve **model** seçilir. Marka listesi: Apple, Samsung, Xiaomi, POCO, Huawei, Honor, Oppo, Realme, Vivo, OnePlus, Google, Motorola, Nokia, Tecno, Infinix, Casper, General Mobile, Reeder (yüzlerce model). Listede olmayan marka/model yazılarak eklenir ("... olarak kullan"). İsteğe bağlı **varyant** (renk, depolama, kalite) yazılır.
- Ürün adı ve kategori kendiliğinden oluşur: ör. "Apple iPhone 11 128GB Siyah", "Kılıf — Apple iPhone 11 Silikon Şeffaf", "Ekran (Yedek Parça) — Samsung Galaxy A54". Adı sonradan elle düzeltebilirsiniz.
- **Kategoriler gruplu:** Cihazlar / Telefon Aksesuarları / Genel Aksesuarlar / Yedek Parça / Diğer başlıkları altında hazır gelir (Yeni ve Düzenle ekranlarında). Eski kategorileriniz ("Ekran" gibi) "Mevcut diğer kategoriler" altında kalır.
- **Tedarikçiye giden mesaj artık ürünü net anlatıyor:** ürün adı, tür/kategori, ürün kodumuz, sizdeki kod/barkod, mevcut stok, istenen miktar. Sipariş listesi ve kritik stok uyarısı da kategori ve kodu gösterir. Sarf malzeme fiyat isteme mesajına da kategori eklendi.
- **Tedarikçi mesajlarının sonu artık 2 net soru soruyor:** 1) Bu ürün elinizde var mı? 2) Birim fiyatı nedir? (Envanter tekil mesaj, sipariş listesi ve sarf malzeme fiyat isteme mesajlarında; teslim süresi ve KDV sorulmaz.)

## v12 — "Stok var ama satış yapılamıyor" düzeltmesi
- Satış, ekrandaki (eski kalabilen) stok sayısına göre reddedilmez; stok yeterliliği **veritabanında** kontrol edilir. Yetersizse mesaj gerçek stoğu gösterir ("sistemdeki güncel stok: N").
- **Çift dokunma koruması:** "Satışı Tamamla" basılınca buton "Kaydediliyor..." olur ve ikinci basış yok sayılır. (Yavaş bağlantıda ikinci basış, birinci işlemin düştüğü stoğu görüp "stok yok" hatası veriyordu.)
- Satış penceresi açılırken stok yeniden çekilir.
- Satış kaydedilemezse gerçek hata nedeni toast'ta görünür.
- **Eksik SQL sütunları artık satışı/tamiri engellemez:** yeni sürümlerle eklenen sütunlar (ek maliyet, taksit, takas, aşama, IMEI vb.) veritabanında henüz yoksa kayıt, bu sütunlar olmadan yapılır (o özelliğin verisi kaydedilmez). SQL dosyalarını çalıştırınca tam özellikler açılır.
- **Son ürün (stok 1) artık satılabilir, stok 0'a düşer ("tükendi" olur):** Satışta stok düşme yöntemi değiştirildi; veritabanındaki özel SQL fonksiyonuna bağlı değil. Güncel stok okunur, yeterliyse "stok hâlâ aynıysa" koşuluyla düşürülür (aynı anda iki satış yapılırsa ikincisi reddedilir). Hata olursa gerçek hata metni ekranda görünür.

## v13 — 📥 Alışlar sayfası (alış ve satış tek sistemde)
**SQL:** `supabase-fixes-v9-migration.sql` çalıştırın. Menüde yeni **Alışlar** sayfası (Envanter yetkisiyle açılır).
- **Tedarikçiden Alış:** tedarikçi seç (yoksa ➕ Yeni Tedarikçi), fatura no, tarih. Satır ekle: *mevcut ürüne stok ekle* (listeden ara) ya da *yeni ürün* (tür → marka → model → varyant, adı otomatik). Adet, birim alış fiyatı (TL/USD/EUR; kur otomatik), kâr % ve satış fiyatı (boşsa maliyet+kâr), min. stok, IMEI. Çok kalemli alış yapılabilir.
- **Müşteriden Alış (ikinci el):** satıcıyı kayıtlı müşteriden seç ya da elle yaz; cihaz (tür/marka/model), IMEI, durum notu, ödenen bedel. Kaydedince resmi **alım belgesi** yazdırılır. T.C. kimlik no belgeye basılır, kaydedilmez.
- **Otomatik entegrasyon:** kaydedilen her ürün **envantere eklenir** (stok artar / yeni ürün kodu atanır) ve **Satışlar'da hemen satılabilir**. Ödenen tutar kasaya **gider** olarak yazılır. Ödemesi eksik kalan kısım **Tedarikçiler sayfasında borç** görünür. Aynı IMEI iki kez stoğa girilemez.
- **Ödeme durumu:** Ödendi / Kısmi / Ödenmedi (borç). Alış detayından "Ödeme Yap" kalan borcu kapatır ve kasaya gider yazar; Tedarikçiler sayfasındaki "Ödeme Yap" tutarı en eski borçlu alıştan başlayarak dağıtır.
- **Güvenli kayıt:** envanter adımı başarısız olursa yapılanlar geri alınır, hiçbir kayıt yarım kalmaz (eskiden cihaz stoğa eklenemese de kasaya gider yazılıp belge çıkabiliyordu — "1000 TL'ye cihaz almış görünüyor ama satışta yok" sorununun sebebi buydu).
- Alış geçmişi: arama (alış no, taraf, ürün, IMEI), tür/ödeme durumu filtresi, sayaç kutuları, alış fişi yazdırma, Excel.
- Mutabakat Merkezi artık ödenmiş ama kasada gideri olmayan alışları da gösterir.
- Envanter sayfasındaki "Cihaz Alımı" butonu yerine **Alış Yap** (Alışlar sayfasını açar).

## v14 — Envanterde stok azaltınca tedarikçi borcu da düşer
- Envanterdeki **+ / −** düğmeleri ve **Düzenle** ekranında stok değiştirme artık "alış düzeltmesi" sayılır: stok artarsa tedarikçi borcu artar, **stok azaltılırsa aynı adet kadar borç da düşer** (yanlış girilen alış geri alınır). Borçlu ürünlerde "borcundan düşüldü" bilgisi çıkar.
- Satışlar stoğu otomatik düşürür ve tedarikçi borcunu **etkilemez** (mal zaten alınmıştı). Fire/kayıp için stok azaltırsanız da borç düşer; bunu istemiyorsanız stok sayımı yerine Satış/İptal akışını kullanın.

## v14 — Envanter ➕/➖ artık alış/iade akışına bağlı
- **➕ (Stok Girişi):** düğmeye basınca pencere açılır. "🛒 Tedarikçiden satın alındı" seçilirse tedarikçi, birim alış fiyatı, para birimi ve ödeme durumu (Ödendi/Kısmi/Ödenmedi) sorulur; **Alışlar'a kaydedilir**, ödenmeyen kısım tedarikçi borcu olur, ödenen kasaya gider yazılır. "🔧 Sadece sayım düzeltmesi" seçilirse yalnızca stok artar (alış/borç oluşmaz).
- **➖ (Stok Çıkışı):** "↩️ Hatalı alış girişini düzelt / tedarikçiye iade" seçilirse ilgili alış kaydı küçülür, **tedarikçi borcu da düşer**; alış zaten ödenmişse fark kasaya "Tedarikçi İadesi" geliri olarak yazılır. "📉 Satış dışı çıkış (kayıp, hasar, sayım farkı)" seçilirse stok azalır, borç aynı kalır. (Satış yapınca stok zaten otomatik düşer; bu ekran satış için değildir.)
- **Yeni Stok Ürünü ekleme:** tedarikçi seçilip adet girildiyse alış otomatik **Alışlar'a işlenir**; ödeme durumuna göre kasaya gider yazılır ve borç oradan izlenir.
- Tedarikçiler sayfasındaki borç, Alışlar kayıtlarıyla izlenen adetleri eski ürün-bazlı hesapta tekrar saymaz (çift borç yok).
- Düzenle ekranındaki "Miktar" değişikliği alış kaydı oluşturmaz (sayım düzeltmesidir); satın alma için ➕ veya Alışlar kullanılır.

## v15 — Test sırasında bulunanlar
- **Min. stok 0 = uyarı yok:** Min. stok 0 girilen ürün (ör. ikinci el cihaz) stoğu 0'a düşünce artık "Kritik Stok" sayılmaz, bildirim üretmez, sipariş listesine girmez. (Min. stok 1 ve üzeri eskisi gibi çalışır.)
- **Finans'ta yeni kayıt en üstte:** Aynı gün yapılan kayıtlar artık oluşturulma saatine göre sıralanır (en yeni en üstte). Eskiden aynı tarihli kayıtların sırası karışıyordu.
- **Toplam Gelir / Toplam Gider şişmesi giderildi:** Satış iptali ve iadesi, eşantiyon iptali, tedarikçi iadesi gibi ters kayıtlar artık brüt gelir/gideri şişirmez; ilgili tarafa mahsup edilir (Finans, Raporlar ve Gün Sonu raporu). Kasadaki NET tutar değişmez, kayıtlar listede aynen durur.
- **Bildirim (toast) pencerelerin üstünde:** Hata/başarı mesajları artık açık pencerelerin (ör. Yeni Satış) arkasında kalmıyor; hata mesajları 12 saniye kalıyor ve dokununca kapanıyor (eskiden 3 saniyeydi ve pencerenin arkasında okunamıyordu).
- **Satış kartında "Detay / İade" butonu:** Kısmi ürün iadesi, taksit planı, ödeme dağılımı ve gerçek kâr satış detay penceresindeydi ama listeden açılmıyordu (sadece kutular/arama/karekodla açılıyordu). Artık her satış kartında "Detay / İade" butonu var.
- **Taksitli satış düzeltmesi (SQL: `supabase-fixes-v10-migration.sql`):** Eski tabloda "installments" adlı tam sayı sütunu vardı, taksit planı oraya yazılamıyor ve satış kaydedilemiyordu. Plan artık ayrı bir sütunda (`installment_plan`) tutulur. Sağlık kontrolü artık sütun tiplerini de denetler.
- **"Sil" butonu satış kartından kaldırıldı:** Yanlışlıkla basılıp kasa kayıtlarını silmesin diye "Kalıcı Sil" sadece yöneticiye ve satış detay penceresinde duruyor. Günlük kullanımda "İptal" kullanılır (kayıt ve ters kayıt korunur).
- **Stok hareket geçmişi eksiği (Bölüm 2 testinde bulundu):** Yeni ürünün ilk stoğu (Alışlar'dan, Envanter'den "Yeni Ürün" ile ya da takasla gelen) hareket geçmişinde görünmüyordu; artık "Alış ALS-…", "Yeni ürün — ilk stok", "Takas YTS-…" satırı yazılır.
- **Ürün kartındaki ödeme rozeti yanıltıcıydı:** Alışlar'dan eklenen ürün "Ödenmedi" alışta bile kartta "Ödendi" gösteriyordu (eski borç alanı çift sayım olmasın diye "ödendi" tutuluyor). Artık rozet alış kaydının gerçek durumunu gösterir (Ödendi / Kısmi / Ödenmedi).
- **Tedarikçi borcunda "sahte eski borç" hatası (Bölüm 2 testinde bulundu):** Tedarikçisi olmayan ve eski "ödeme durumu"=ödenmedi (varsayılan) kalmış bir ürüne ➕/Alışlar ile ilk kez tedarikçiden alış yapılınca, ürüne o tedarikçi atanıyordu ve ürünün ESKİ stoğu da (hiç o tedarikçiden alınmamış olsa bile) tedarikçiye borç yazılıyordu (örn. ₺5 yerine ₺13). Artık böyle üründe eski ödeme durumu "ödendi" yapılır; ürünün zaten bir ana tedarikçisi varsa değiştirilmez. Ayrıca Alışlar kayıtlarında izlenen adetler, hangi tedarikçiden olursa olsun, eski hesapta tekrar sayılmaz.
- **Tamir kartında ödeme rozeti (Bölüm 3 testinde bulundu):** "Kısmi" ya da "Ödenmedi" açılmış bir tamirin kalanı Tahsil Et ile tamamen alınınca kart hâlâ "Kısmi" gösteriyordu; artık "Ödendi" gösterir.
- **Tamir tarihi bir gün geri görünüyordu (Bölüm 3 testinde bulundu):** Saatli (timestamptz) tarih sütunları yerel güne çevrilir; Pano'daki "kaç gündür" de buna bağlı olarak düzeldi.

## Test raporu (Ekim 2026, Claude in Chrome ile uçtan uca)
32 adımın 29'u ilk denemede beklendiği gibi çalıştı; 1.12 (çift tıklama) elle denenecek. Bulunan ve bu pakette düzeltilenler: taksitli satış (1.8), tedarikçi "sahte eski borç" (2.6), stok hareketinde ilk stok eksikliği (2.1), ürün kartı ödeme rozeti (2.1), tamir tarihi bir gün geri (3.1/3.7), tamir ödeme rozeti (3.5), Gelir/Gider toplamlarının şişmesi (4.3), Finans kayıt sırası, min. stok 0 uyarısı, bildirimin pencere arkasında kalması, satış kartında iade butonunun bulunamaması, Sil butonunun İptal'in yanında olması.
Yüklemeden sonra yeniden denenecekler: 1.8 (taksitli satış), 2.1 (Hareket geçmişinde "Alış ALS-…"), 2.6 (Tedarikçiler borcu = Alışlar borcu), 3.5 (tahsilat sonrası "Ödendi" rozeti), 4.3 (Toplam Gelir/Gider şişmiyor).
- **Tahsil Et sonrası açık Borç penceresi yenilenmiyordu:** Liste yenilenince açık penceredeki müşteri de güncellenir.
- **Finans toplamlarının altına açıklama:** Toplam Gelir/Gider ters kayıtlar mahsup edilmiş değerdir (liste kategorileri ham halini gösterir; net aynı).
- **Stok hareket geçmişi boş kalıyorsa:** `supabase-stok-hareketleri-onar.sql` (tablo doluysa silmez). Sağlık kontrolü artık bu tablonun sütunlarını da denetler.
- **iPhone ana ekran uygulamasında WhatsApp (yeni yaklaşım):** ERP ana ekrandan açıldığında, kodla başka adrese geçmek iOS'un X düğmeli "uygulama içi tarayıcı" penceresini açıyordu. Bu modda WhatsApp gönderimi artık küçük bir pencerede yapılır: mesaj gösterilir/düzenlenir, **"📲 WhatsApp'ta Aç"** gerçek bir bağlantıdır (dokununca doğrudan WhatsApp açılır); olmazsa **"📋 Mesajı Kopyala"** ve **"📤 Paylaş"** yedekleri vardır. Safari, Android ve bilgisayarda davranış aynıdır. (Ana ekran uygulamasında hangi düğmenin sorunsuz çalıştığı test edilecek.)
- **WhatsApp'tan dönünce sayfa başa atıyordu:** WhatsApp'a geçmeden önce kaydırma konumu saklanır; sayfa yeniden yüklenirse aynı konuma geri kaydırılır (içerik <main> kutusunda kaydığı için window değil o kutu kullanılır).
- **Sarf malzeme Excel yüklemede Min. Stok 0 → 10 oluyordu:** Artık Excel'de 0 yazılan Min. Stok 0 kalır (boş bırakılırsa 10).

## v16 — Tedarikçi hafızası (SQL: `supabase-fixes-v11-migration.sql`)
- **Demirbaşlara "Tedarikçi" alanı:** Ekleme/Düzenleme ekranında ve Excel'de ("Tedarikçi" sütunu). Kartta 🚚 ile görünür.
- **Demirbaş kartında 💬 düğmesi:** Aynı üründen tekrar almak için kayıtlı tedarikçiye WhatsApp'ta hazır mesaj açar (ürün adı + "elinizde var mı? birim fiyatı nedir?"). Gönder'e siz basarsınız.
- **Tedarikçiler > "Ürünleri" düğmesi:** O tedarikçiden aldığımız envanter, sarf malzeme ve demirbaşları listeler; istediklerinizi seçip tek mesajda WhatsApp'tan fiyat/stok sorarsınız.
- Sarf malzemede zaten "Fiyat İste" vardı (kritik stok → tedarikçi); tedarikçi alanı doluysa aynı şekilde çalışır.
- Not: WhatsApp mesajı otomatik hazırlanır ama gönderme düğmesine sizin basmanız gerekir (tam otomatik gönderim ücretli WhatsApp Business API gerektirir).

## v17 — Tedarikçi seçimi ve çoklu kategori
- **Sarf Malzeme ve Demirbaş formlarında Tedarikçi artık açılır listeden seçilir** (elle yazmak gerekmez). Listede olmayan eski bir değer varsa "(kayıtlı değil)" ile görünür, kaybolmaz.
- **Tedarikçi eklerken/düzenlerken Kategori çoklu seçim:** Kategoriler dokunarak açılıp kapanan etiketlerdir; bir tedarikçi birden çok kategoride olabilir. **"Yeni kategori ekle"** kutusuyla istediğiniz kategoriyi ekleyebilirsiniz; kaydedilen kategori diğer tedarikçilerde de seçenek olarak görünür. Hiçbiri seçilmezse "Diğer" kaydedilir.
- Tedarikçi kartında her kategori ayrı etiket olarak görünür; Kategori filtresi ve "Kategori" kutusu çoklu kategoriyle çalışır (kutu, kullanılan kategorileri ve her birindeki tedarikçi sayısını gösterir). Eski tek kategorili kayıtlar aynen çalışır; SQL değişikliği gerekmez.
- **Ayarlar > Bağlantı Durumu** artık 10 yerine 20 modülü kontrol eder: Demirbaşlar, Alışlar, Tedarikçi Ödemeleri, Cihaz Alımları, Görevler, Kasa Sayımları, Ödeme Takvimi, Stok Hareketleri (sütun kontrolü dahil), Aktivite Logu eklendi.
- **Envanter sayfası:** "Canlı Döviz Kurları" kutusu kaldırıldı (kurlar yine arka planda otomatik alınır ve fiyat hesaplarında kullanılır; ürün ekleme penceresinde güncel kur satırı duruyor). Sayfa başlığı "Stok Yönetimi" yerine **"Envanter"** oldu.
- **"Finans" sayfası "Kasa" oldu:** Menüdeki adı, sayfa başlığı ("💰 Kasa"), "Yeni Kasa İşlemi" penceresi, personel yetki listesindeki adı ve uyarı metinleri güncellendi. Arka plandaki yetki anahtarı ("Finans") aynı kaldığı için mevcut kullanıcıların yetkileri bozulmaz; eski aktivite kayıtlarında modül adı "Finans" olarak görünmeye devam eder.
- **Alış para birimi varsayılanı TL:** Envanter ➕ "Tedarikçiden satın alındı" ve Alışlar > Yeni Alış (mevcut ürün) artık her zaman TL ile açılır (eskiden ürünün önceki dövizli alış para birimiyle, yani USD ile açılıyordu). Önceki alış dövizliyse fiyat kutusu boş başlar.
- **Yanlış girilen alışı düzeltme (borç bakiyesi):** Alış detayında her satırın yanında **"✏️ Fiyatı düzelt"** vardır (tedarikçiden alışlarda). Birim fiyat ve para birimi değiştirilince alış toplamı, kalan borç (Tedarikçiler sayfasındaki borç) ve ürünün alış fiyatı birlikte güncellenir. Ödenen tutar yeni toplamdan fazlaysa fazlası kasaya "Tedarikçi İadesi" geliri olarak yazılır. Önceki düzeltme yolu (ürünü Envanter'den düzenlemek) alış kaydını ve borcu değiştirmediği için borç aynı kalıyordu.
- **Envanter > Ürün Ekle: alış para birimi varsayılanı artık TL** (eskiden USD seçili geliyordu).
- **Envanter'de ürünün alış fiyatı/para birimi düzeltilince tedarikçi borcu da düzelir:** Borç, Alışlar kayıtlarından hesaplanır; ürün düzenlemesi bu kayıtlara dokunmuyordu (yanlış USD girilip düzeltilse de borç eski kalıyordu). Artık düzenleme kaydedilince, ürünün eski fiyatla kayıtlı alışları bulunur ve "Alış kaydı ve borç da yeni fiyata göre düzeltilsin mi?" diye sorulur. Evet derseniz alış toplamı, kalan borç ve (fazla ödeme varsa) kasaya iade geliri birlikte düzelir. Daha önce düzeltilmiş ürünler için: Alışlar > ilgili alış > Detay > "✏️ Fiyatı düzelt".
- **Alışlar sayfası açılmıyordu ("Application error: a client-side exception"):** Alış fiyatı düzeltme için eklenen 4 durum (state) kancası, sayfanın yetki kontrolünden SONRA tanımlıydı; React kancaların her çizimde aynı sayıda çağrılmasını ister, bu yüzden sayfa çöküyordu. Kancalar yetki kontrolünden önceye taşındı. Tüm sayfalar aynı hata için tarandı, başka sorun yok.
- **Hata ekranı ve sürüm yazısı (v31):** Bir sayfa çökerse artık boş "Application error" yerine hatanın metni gösterilir (menü yerinde kalır, "Yeniden dene" düğmesi vardır). Menünün altında "Sürüm vNN" yazısı görünür; canlıda hangi sürümün çalıştığı buradan anlaşılır. Alış kayıtlarındaki bozuk/eksik satırlar sayfayı çökertmeyecek şekilde güvenli okunur.
- **Envanter'de adet düzeltince Alışlar ve borç da düzelir (tek yerden düzeltme):** Tedarikçili bir ürünün adedini düzenleme ekranında değiştirip kaydedince tek soru sorulur. Azalışta "Tamam" = hatalı/iade edilen alışın düzeltmesi: stok, Alışlar kaydındaki adet ve tedarikçi borcu birlikte düşer (ödenen fazlası kasaya "Tedarikçi İadesi" yazılır). Artışta "Tamam" = tedarikçiden alınan ek ürün: stok artar, Alışlar'a yeni (ödenmemiş) alış kaydı eklenir ve borç artar. "İptal" = sadece sayım/kayıp düzeltmesi: alış kaydı ve borç değişmez. Böylece Envanter ile Alışlar arasında uyuşmazlık oluşmaz; Alışlar'da ayrıca adet düzeltmeye gerek kalmaz. Tedarikçisiz ürünlerde davranış aynıdır.

## v33 — Alışlar'da adet düzeltme ve silme
- **🔢 Adedi düzelt** (alış detayında, her ürün satırında; tedarikçiden alışlar): Stok, alış toplamı ve tedarikçi borcu birlikte düzelir. Adet azalırsa ödenen fazlası kasaya "Tedarikçi İadesi" geliri yazılır; satılmış ürünün adedi azaltılamaz (stok yetersizse reddedilir). Stok işlemi başarısız olursa alış kaydı değişmez, alış kaydı güncellenemezse stok geri alınır.
- **🗑️ Alışı Sil** (sadece yönetici): Ürünler stoktan düşer (stok yetersizse hiçbir şey silinmez, nedeni yazılır), ödenen tutar kasaya "Tedarikçi İadesi" geliri olarak yazılır (kasa geçmişi silinmez), borç alış kalkınca otomatik düşer. Alışla oluşan yeni ürünün kartı Envanter'de 0 stokla kalır. İşlem Aktivite Logu'na yazılır.

## v34 — Müşteri düzeltmeleri
- **Müşteri telefonu/adı düzeltilince satış ve tamir kayıtları da güncellenir:** Satışta müşterinin adı ve telefonu kopya olarak saklandığı için, yanlış yazılıp sonradan düzeltilen numara satış kaydında ve WhatsApp'ta eski kalıyordu. Artık müşteri kaydedilince (değişiklik olmasa da "Güncelle"ye basmak yeterli) o müşteriye bağlı bütün satışlardaki ad/telefon yenilenir; müşteriye bağlı olmayan eski satışlar eski ad+telefon eşleşmesiyle bulunur. Tamirlerde ad güncellenir, telefon ise eski numarayla aynıysa güncellenir.
- **Satışlardan WhatsApp:** Müşteri kayıtlıysa mesaj GÜNCEL müşteri telefonuna gider (satıştaki kopya yalnızca müşteri bulunamazsa kullanılır).
- **Müşteri Düzenle penceresine Şehir, Adres ve Notlar alanları eklendi** (adres değiştirilemiyordu); pencere küçük ekranda kaydırılabilir.

## v35 — iPhone'da barkod etiketi yazdırma
- **Sorun:** Envanter > barkod etiketi penceresindeki "Yazdır" düğmesi iPhone ana ekran uygulamasında hiçbir şey yapmıyordu (iPhone bu tür pencerelerde `window.print()` komutunu desteklemiyor).
- **Çözüm:** iPhone'da etiket penceresinde **"📤 Paylaş / Yazdır"** düğmesi çıkar. Etiketler (50x31 mm, 3 sütun, A4 sayfaya dizili; 24'ü aşarsa birden çok sayfa) 300 dpi görsel olarak hazırlanır, barkod JsBarcode ile taranabilir Code128 çizilir ve iPhone paylaşım menüsü açılır; oradan **Yazdır** (AirPrint), Dosyalara Kaydet veya etiket yazıcı uygulaması seçilir. Masaüstü ve Android'de değişiklik yoktur ("Yazdır" aynen çalışır).
- Not: Fiş, Tamir Formu gibi diğer belgelerin "Yazdır" düğmesi de aynı iPhone kısıtına takılabilir; bunlar için ayrıca bakılacak.

## v36 — Tüm "Yazdır" düğmelerinde iPhone desteği
- iPhone ana ekran uygulamasında `window.print()` çalışmadığı için, yazdırma penceresi açan **her belgede** (Satış Fişi, Tamir Fişi/Formu, Tamir Teklifi, Alış Belgesi, Cihaz Alım Belgesi, Gün Sonu Raporu, Kasa Sayımı, Raporlar sayfası, QR etiketi) iPhone'da **"📤 Paylaş / Yazdır"** düğmesi çıkar. Belge görsel olarak hazırlanır (A4, uzunsa birden çok sayfa; QR etiketi tek görsel) ve iPhone paylaşım menüsü açılır: Yazdır (AirPrint), Dosyalara Kaydet, WhatsApp vb. Görsel hazırlama için html2canvas kütüphanesi internetten (jsDelivr) yüklenir.
- Raporlar sayfası da ortak yazdırma penceresini kullanır (masaüstünde otomatik yazdırma korunur).
- Barkod etiketi sayfası kendi (taranabilir barkodlu) paylaşım düğmesini kullanır (v35).
- Masaüstü ve Android'de değişiklik yoktur: "Yazdır" aynen çalışır, Paylaş düğmesi gizlidir.

## v37 — iPhone'dan rulo/etiket yazıcıya barkod etiketi
- **Sorun:** Paylaş/Yazdır, etiketleri A4 boyutunda tek görsel olarak gönderiyordu; rulo (etiket) yazıcı A4 görseli kağıt genişliğine sığdırınca 24 etiketlik sayfa küçüldü ve tek etiket rulonun sol üstünde minicik kaldı.
- **Çözüm:** Barkod etiketi penceresinde (iPhone) **Etiket ölçüsü** (40×30, 50×30, 50×31, 60×40, 70×40, 80×50, 100×50, 100×100, 100×150 mm veya "Özel ölçü") ve **Düzen** seçimi eklendi. **"Tek etiket"** düzeninde her etiket, seçilen ölçüde (300 dpi) ayrı bir görsel olarak gönderilir; yazıcı görseli kağıt genişliğine sığdırdığı için etiket ölçüsü rulonun/etiketin gerçek ölçüsüne eşit seçilmelidir. "A4 sayfaya dizili" düzeni normal yazıcı içindir. Yazılar ve barkod seçilen ölçüye göre ölçeklenir. Son seçim hatırlanır.
- **Barkod etiketi (iPhone Paylaş): logo ve başlık seçenekleri (v38):** Paylaşılan etiket görselinde firma LOGOSU yoktu (ekran/masaüstü sürümünde vardı); eklendi. Seçenek paneline **"Logo ve firma adı"** kutusu (kapatılırsa başlık hiç basılmaz, barkoda daha çok yer kalır) ve **Başlık** stili eklendi: **Sade (siyah-beyaz / termal yazıcı)** — beyaz zeminde siyah yazı + ince çizgi, termal yazıcıda okunaklı basar (varsayılan); **Koyu zemin (renkli yazıcı)** — yeşil bant. Seçimler hatırlanır.

## v39 — İndirimle borç kapatma, alışta iskonto, toplu alış, Excel ile alış, satışta iskonto, Kasa hızlı işlemleri
(SQL: `supabase-fixes-v12-migration.sql` — indirim kayıt tablosu)
- **İndirimle kapat (müşteri + tedarikçi):** Borç / Ödenen / İndirim (₺ ya da %) / Kalan önizlemesi; "Kalanı indirim yap", "Tamamını öde". **Kasaya yalnızca gerçek ödenen** yazılır. Müşteride indirim satışın/tamirin toplam tutarını düşürür (ciro indirimli tutardan hesaplanır, fişte iskonto görünür); tedarikçide alış toplamı ve satırların net fiyatı düşer (liste fiyatı saklanır). Açıldığı yerler: Kasa ("💰 Müşteriden Tahsilat", "🏭 Tedarikçiye Ödeme"), Müşteriler > Borç ("İndirimle Kapat / Toplu Tahsilat"), Tedarikçiler > Ödeme Yap. Müşteri borcu Müşteriler sayfasıyla aynı kaynaktan hesaplanır (satış + tamir kalanı + elle borç; iptal ve hediye hariç). Ödeme en eski borçtan, indirim ödemeden sonra kalan borçlara en eskiden başlayarak dağıtılır.
- **İndirim kaydı + rapor:** `settlement_discounts` tablosu. Raporlar > Gerçek Kâr: "Tedarikçiden alınan indirim" kâra eklenir; "Müşteriye verilen tahsilat indirimi" bilgi olarak gösterilir (cirodan zaten düşülmüştür).
- **Alışta iskonto:** Her ürün satırında ürün iskontosu (% = liste fiyatın yüzdesi, ₺ = satırın toplamından düşen tutar) ve alışın tamamına genel iskonto (satırlara orantılı dağıtılır; stok maliyeti iskontolu net fiyattan oluşur). Alış detayında "liste → net (−%)" ve "İskonto kazancı".
- **Çok ürün tek seferde:** "Çok ürün: listeyi yapıştır" (ürün; adet; birim fiyat; iskonto %, Notlar/Excel'den); Envanter'e **📥 Toplu Alış** düğmesi; Ürün Ekle'de tedarikçi seçilince Toplu Alış'a yönlendirme kutusu. Aynı adlı ürün (Türkçe harf ve büyük/küçük harf farkı yok sayılır) varsa stoğuna eklenir, yoksa yeni ürün açılır.
- **Excel ile alış:** Alışlar > 📥 Excel ile Alış (`Alis-Yukleme-Sablonu.xlsx`). Tedarikçiye göre gruplanır, her tedarikçi için tek (ödenmemiş) alış kaydı; **hata varsa hiçbir kayıt yapılmaz**, satır numaralı hata listesi gösterilir.
- **Satışta iskonto:** Sepette ürün bazlı iskonto (% / ₺) ve genel iskontoda ₺/% geçişi; azami iskonto sınırı satır + genel iskontonun toplamına uygulanır; fişte liste fiyatı üstü çizili görünür. (Satış düzenleme ekranı eski haliyle kalır.)
- **Düzeltme:** Tedarikçi/ürün adı eşleştirmesi Türkçe "İ/ı" farkında hata veriyordu ("TEST TEDARİKÇİ" = "test tedarikci" artık eşleşir).
- **Bağlantı Durumu:** "İndirim Kayıtları" modülü eklendi.
- **Test:** `TEST-SENARYOLARI.md` Bölüm 6 (v39 senaryoları) ve `supabase-test-kayitlarini-sil.sql` (yalnızca TEST kayıtlarını silen, önce deneme modunda çalışan betik).

## v40 — Claude in Chrome test turunda (Bölüm 6) bulunan düzeltmeler
- **Ürün maliyeti artık AĞIRLIKLI ORTALAMA:** Mevcut ürüne yeni alış yapılınca eski stok eski maliyetle, yeni adet yeni maliyetle ortalanır (örn. 10 adet ₺81 + 1 adet ₺100 → ₺82,73). Eskiden son alış fiyatı eskisinin üzerine yazılıyordu; bu yüzden kâr hesabı bozuluyor ve "satış fiyatı maliyetin altında" uyarısı yanlış çıkıyordu. Eski maliyet farklı dövizdeyse (kur bilinmiyor) son fiyat yazılır.
- **Envanter kartı ödeme rozeti:** Toplu Alış / ➕ stok / adet düzeltme sonrası alış listesi yenilenmediği için kart "Ödendi" gösteriyordu; artık alış sonrası rozet güncellenir (ödenmemiş alış "Ödenmedi" görünür).
- **Satış fişinde ürün iskontosu:** "Liste Toplamı" ve "Ürün İskontosu" satırları eklendi (genel iskonto varsa "İskonto" satırı yine ayrıca görünür).
- **Tedarikçi kartında sipariş sayısı:** Alışla izlenen ürün hem ürün hem alış olarak sayılıyordu (tek alış "2 sipariş"); düzeltildi.
- Bilerek böyle: Borç kapatırken sonradan yapılan **tedarikçi indirimi** stok maliyetini değiştirmez (kâra "alınan indirim" olarak ayrıca eklenir); alış anında girilen iskonto ise stok maliyetine net fiyat olarak yansır.

## SQL araçları (v40 sonrası)
- **Tedarikçi ödemeleri tablosu onarımı:** Eski bir sürümden kalma `supplier_payments` tablosunda `supplier_name` sütunu olmayabilir; uygulama bu tablodaki hatayı sessizce yuttuğu için Bağlantı Durumu "0 kayıt" gösteriyordu. `supabase-tedarikci-odemeleri-onar.sql` tabloyu güvenle onarır (doluysa silmez). Sağlık kontrolü artık supplier_payments, purchases, cash_counts, scheduled_payments, device_purchases, stock_movements ve settlement_discounts sütunlarını da denetler.
- **TEST silme betiği sağlamlaştırıldı:** Kasa tablosunda doğru sütun adları (`related_table`/`related_id`) kullanılıyor; tablosu ya da sütunu veritabanında olmayan adımlar hata vermek yerine "ATLANDI" olarak listelenir.

## v41 — Teknik servis: yeni müşteri kaydı ve marka/model seçimi
- **Yeni müşteri Müşteriler'e eklenmiyordu (hata):** Tamir formunda müşteri listeden seçilmeyip ad/telefon elle yazıldığında tamir kaydedilirken müşteri hiç oluşturulmuyordu (sadece tamire ad/telefon yazılıyordu). Artık tamir kaydedilirken yeni müşteri **Müşteriler'e de eklenir**; aynı telefon (son 10 hane) zaten kayıtlıysa yenisi açılmaz, tamir o müşteriye bağlanır. "Detaylı Ekle" penceresinden eklenen müşterinin müşteri kodu da tamire bağlanıyor (eskiden kod boş kalıyordu, tamir müşteriye sadece adla bağlıydı).
- **Marka ve model listeden seçilir:** Cihaz türü Telefon/Tablet iken marka (Apple, Samsung, Xiaomi... 18 marka) ve seçilen markanın modelleri aranarak seçilir; listede olmayan yazılabilir. Cihaz türü varsayılan "Telefon" oldu. Diğer cihaz türlerinde (laptop vb.) eskisi gibi yazılır.

## v42 — Teknik servis: parça seçimi, otomatik ücret, hazır işlemler, kayıtta otomatik stok düşme
- **Yeni tamir formunda "Kullanılacak Parçalar" (Parça belli / Belirsiz):** Parça belliyse envanterden parça + adet seçilir (satış fiyatı görünür). Kayıt açılırken seçilen parçalar **stoktan otomatik düşer**, tamire parça listesi ve parça maliyeti yazılır. Önce hepsi için stok yeterli mi kontrol edilir; yetersizse hiçbir şey düşmez ve kayıt yine açılır (parçalar kayıt içinden eklenir). Belirsizse parça seçilmez; tamir işleme alınınca kayıt içinde "Kullanılan Parçalar"dan eklenir (orada "Önerilen ücret" ve "Ücrete yaz" düğmesi çıkar).
- **Otomatik ücret:** İşlem seçilmediyse ücret = parçaların SATIŞ fiyatları toplamı + üzerine işçilik % (Ayarlar > Teknik Servis İşçilik Yüzdesi, varsayılan %30; kayıtta o tamir için değiştirilebilir). İşlem seçildiyse ücret = parçaların düz satış fiyatı + seçilen işlemlerin fiyatı (işçilik işlemin içinde, yüzde eklenmez). Ücret kutusu elle değiştirilebilir (otomatik hesap durur, "↺ otomatik hesaplanana döndür"). İskonto kullanıcıya bırakıldı (eskisi gibi elle).
- **Hazır işlemler + Özel fiyat:** Ekran değişimi, Batarya değişimi, Şarj soketi, Arka kapak/cam, Kamera, Yazılım/format, Cihaz bakımı — fiyatları Ayarlar > Teknik Servis Hazır İşlem Fiyatları'ndan düzenlenir/eklenir/silinir (başlangıç değerleridir, kendi piyasanıza göre güncelleyin). **✏️ Özel fiyat** seçilince tutarı kendiniz yazarsınız. Seçilen işlemler tamir notuna "İşlemler: ..." olarak yazılır.

## v43 — Yedek parça / ürün ayrımı, telefon kutuları, telefonda ekrana sığma
- **Satışta yedek parça çıkmaz:** Satış ürün listesinde kategorisi "Yedek Parça ..." olan ürünler gösterilmez (teknik servis içindir).
- **Teknik serviste sadece yedek parçalar çıkar:** Yeni tamir formundaki ve kayıt içindeki parça seçicide varsayılan olarak sadece "Yedek Parça" kategorisindeki ürünler listelenir (kılıf, kablo vb. çıkmaz). Listede aradığınız yoksa "Listede yoksa tüm ürünleri göster" bağlantısı vardır.
- **Telefon kutuları:** Müşteri, tedarikçi, personel, randevu, garanti, satış/tamir/alış formlarındaki telefon alanlarında telefonda **sayı tuş takımı** açılır. Kopyalanıp yapıştırılan numara (`+90 (532) 123 45 67`, `0 (532) 123-45-67`, `532 123 45 67`) kendiliğinden **05321234567** olur (boşluk, parantez, tire ve +90 temizlenir). Yurt dışı numara (`+86...`) ve sabit hat bozulmaz.
- **Telefonda ekrana sığma:** (1) Pencereler (dialog) artık ekran genişliğini aşmaz, uzunsa kendi içinde kayar; (2) açılır listelerdeki (ürün/tedarikçi seçimi) uzun adlar satır kırar ve listeyi ekrandan geniş yapmaz; (3) iPhone'un 16px'ten küçük yazılı kutulara odaklanınca sayfayı yakınlaştırması engellendi; (4) ana içerik yatay kaymaz; (5) Tedarikçiler listesinde uzun e-posta/adres kartı 390px ekrandan taşıyordu, düzeltildi. Bu düzeltmeler tüm sayfaları kapsar.

## v44 — Envanter stok renkleri ve toplu minimum stok
- **Stok renkleri:** Envanter'de stoğu **0 olan her ürün kırmızı** (kart kenarlığı, "Tükendi" rozeti, stok çubuğu ve "Stok: 0/x" yazısı); stoğu **minimum adede ya da altına inen (ama 0 olmayan) ürünler sarı** ("Kritik Stok" rozeti). Minimum stok 0 verilmiş ürünlerde (ör. ikinci el cihaz) kritik uyarı yoktur ama stok 0 olunca yine kırmızıdır. Üst özet kartları ayrıldı: **Kritik Stok** (sarı) ve **Tükendi** (kırmızı); kartlara tıklayınca ilgili ürün listesi açılır. Kritik stok uyarı kutusu tükenen varsa kırmızı, yoksa sarı görünür.
- **Ayarlar > Envanter Minimum Stok Adedi (tüm ürünler):** Bir sayı yazıp **"Tüm ürünlere uygula"** denince envanterdeki BÜTÜN ürünlerin minimum stok adedi o sayıya çekilir (onay sorulur, sadece yönetici). Aynı sayı yeni eklenen ürünlerde (Envanter formu, Excel ile yükleme, tedarikçiden alışta yeni ürün) varsayılan olur; müşteriden alınan ikinci el cihazlarda 0 kalır. 0 yazılırsa kritik uyarı kapanır.

## v45 — Tamir düzenleme başlığı ve kullanılan parçalar görünümü
- **Uzun kimlik kaldırıldı:** "Tamir Düzenle" penceresinin başlığında tamirin uzun iç kimliği (168b2858-3972-45be-...) yazıyordu ve kapat düğmesinin üstüne taşıyordu. Artık sadece kısa tamir kodu görünür ("Tamir Düzenle • YTT-0007"). Tüm sayfalar tarandı: başka hiçbir yerde ham kimlik yazdırılmıyor.
- **Kullanılan parçalar tıklanınca görünür:** Teknik Servis listesinde parça kullanılmış (ya da işlem seçilmiş) her kartta **"🔩 Kullanılan parçalar / işlemler (N) ▼"** bağlantısı çıkar. Basınca parça adları, adetleri, her parçanın maliyeti, toplam parça maliyeti ve seçilen işlemler (ekran değişimi vb.) açılır; tekrar basınca kapanır.

## v46 — Stok uyarısı: ürün grubuna göre ve ürün bazında aç/kapat
v44'teki "Tüm ürünlere uygula" bütün ürünlerin minimum stoğunu 5 yaptığı için telefonlar ve hiç gelmeyen yedek parçalar da kritik stok uyarısına giriyordu. Düzeltme iki katmanlı:
- **Ayarlar > Stok Uyarısı (ürün grubuna göre):** 5 grup (📱 Cihazlar, 🛡️ Telefon aksesuarları, 🔌 Genel aksesuarlar, 🔧 Yedek parça, 🧰 Diğer) için uyarı açık/kapalı kutusu ve minimum adet. Varsayılan: Cihazlar ve Yedek parça **kapalı**, aksesuarlar ve Diğer **açık (min. 5)**. **"Gruplara göre tüm ürünlere uygula"** düğmesi envanterdeki bütün ürünleri bu ayara çeker (uyarı açık grupta minimum adet, kapalı grupta 0; sadece değişen ürünler yazılır). Aynı ayar yeni eklenen ürünlerin (Envanter formu, Excel ile yükleme, tedarikçiden alış) varsayılan minimum stoğudur.
- **Ürün kartında 🔔 Uyarı açık / 🔕 Uyarı kapalı düğmesi:** Tek dokunuşla o ürünün uyarısı kapanır (minimum stok 0) ya da açılır (grubun minimum adedi, en az 1). Kapalı ürün kritik stok kutusunda ve sipariş listesinde çıkmaz; stoğu 0 olunca kartta yine kırmızı "Tükendi" görünür.
- Kategori → grup eşlemesi ürün kataloğundan yapılır ("Kılıf", "Yedek Parça - Ekran", "Telefon (İkinci El)"...); katalogda olmayan kategoriler adına göre tahmin edilir, tutmayanlar "Diğer" olur.
- Eski tek kutu ("Envanter Minimum Stok Adedi") kaldırıldı.

## v47 — İskonto görünürlüğü, stoksuz ürünler, sayı klavyesi, sıfır girişi, yeni ürün stok uyarısı
1. **Yapılan indirimler müşteriye görünür:** Müşteri detayındaki "İşlem Geçmişi"nde iskontolu tamir/satış satırlarında artık **Liste fiyatı (üstü çizili) → 🏷️ İskonto −₺... → Toplam** görünür (ürün iskontosu + genel iskonto + borç kapatırken verilen indirim). Aynı bilgi **tamir fişinde** ("Liste Ücreti / İskonto / Anlaşılan Ücret"), **satış detayında** ("Ürün İskontosu"), müşteriye giden **WhatsApp mesajlarında** (satış, tamir, borç detayı) yer alır. İskontosuz kayıtlarda bu satırlar çıkmaz.
2. **Stoksuz ürünler satışta listelenmez:** Satış ekranındaki Envanter Kataloğu'nda stoğu 0 olan ürünler (satılmış ikinci el telefonlar dahil) ve yedek parçalar görünmez. (Barkodla okutulan stoksuz ürün "stokta yok" der.)
3. **Sayı kutularında sayı tuş takımı:** Tüm sayı kutuları (82 yer) telefonda artık sadece **sayı tuş takımı** açar (eskiden rakam+simge klavyesi açılıyordu). Telefon kutuları zaten sayı tuş takımı açıyordu; tamirdeki IMEI kutuları da eklendi. Tarayıcının kendi `prompt` kutuları (garanti süresi, alış ödemesi, müşteri tahsilatı, tedarikçi ödemesi) klavyesi değiştirilemediği için **uygulama içi tutar penceresiyle** değiştirildi.
4. **Sıfır girişi:** Sayı kutusundaki baştaki gereksiz sıfırlar silinir (`050` → `50`), kutu tamamen **boşaltılabilir** (eskiden "0" geri geliyordu), boş bırakılıp çıkılırsa **otomatik 0** olur (en az değeri olan kutuda o değer). Virgül noktaya çevrilir, harf ve simge girilemez. "Boş = otomatik" kutularında (Min. Stok, satış fiyatı) boş kalması korunur.
5. **Yeni ürün stok uyarısı kuralına uyar:** Envanter'de ilk üründen sonra eklenen her yeni ürünün minimum stoğu 5 olarak başlıyordu (form sıfırlanırken elle yazılmıştı) ve uyarı veriyordu. Artık minimum stok boş bırakılırsa ürünün **grubunun** kuralı uygulanır (telefon/yedek parça kapalı, aksesuar açık). Kural ürün oluşturan her yolda (form, Excel, alış, takas, cihaz alımı) kütüphane düzeyinde geçerlidir; "İkinci El" kategorisi cihaz grubuna girer. Min. Stok kutusunda hangi değerin uygulanacağı "Boş = otomatik (N)" olarak görünür.

## v48 — Güncelleme uyarısı, yedek hatırlatma, stok istisnaları, parça siparişi, teslim takibi, ekspertiz, garanti dönüşleri
1. **Yeni sürüm uyarısı:** Yeni sürüm yayındaysa uygulamanın üstünde "🔄 Yeni sürüm (vXX) yayında — Yenile" şeridi çıkar (açık kalan uygulama eski kodla çalışmasın). Sürüm `public/version.json` dosyasından okunur. Güncellemeler bundan sonra yalnızca değişen dosyaları içeren **yama paketi** olarak da verilir.
2. **Yedek hatırlatma:** Son yedek 7 günden eskiyse (ya da hiç alınmadıysa) yöneticiye "💾 Şimdi yedekle / Yarın hatırlat" şeridi çıkar. Son yedek tarihi tüm cihazlarda ortaktır (Ayarlar > Yedeği İndir de tarihi kaydeder).
3. **Stok uyarısı istisnaları korunur:** Kartında 🔔/🔕 ile ya da ürün düzenlemede minimum stoğu elle değiştirilen ürünler "Gruplara göre uygula"da değiştirilmez. Ayarlar'da istisna sayısı ve "İstisnaları sıfırla" düğmesi vardır.
4. **Parça siparişi:** Tamir kartında "📦 Parça sipariş": tedarikçi seçilir, hazır WhatsApp mesajı açılır, tamir "📦 Parça Bekliyor" aşamasına alınır ve sipariş notu yazılır. Parça gelince Alışlar > Tedarikçiden Alış'ta "🔧 Bu alış bir tamir için mi?" ile o tamir seçilir: alınan ürün tamire parça olarak eklenir (eski parçalar korunur, stoktan düşer), tamir "🔧 Tamirde"ye geçer, müşteriye "parçanız geldi" mesajı önerilir.
5. **Bugün sayfası:** Yeni gruplar — "🎁 Teslim Alınmayı Bekleyen Cihazlar" (aşaması "Teslime Hazır" olup N gündür alınmayanlar; N Ayarlar > Teslim Hatırlatma, varsayılan 3) ve "📦 Parça Bekleyen Tamirler". Satırda "🤝 Teslim edildi" / "🔧 Parça geldi, tamire al" düğmeleri ve "son mesaj X gün önce" bilgisi.
6. **İkinci el ekspertiz:** Müşteriden alışta (telefon türü seçilince) ekspertiz listesi: pil sağlığı, Face/Touch ID, ekran, iCloud/Google hesap kilidi, IMEI sorgusu, testler, kozmetik. Hesap kilidi / düşük pil / sorgulanmamış IMEI için uyarı. Özet alım belgesine yazılır ve cihaz satılınca satış fişinde ve satış detayında görünür.
7. **Garanti dönüşleri:** Aynı cihaz (IMEI ya da müşteri + marka/model) tamir garantisi içinde (Ayarlar > Tamir Garantisi, varsayılan 90 gün) tekrar gelirse kartta "↩️ Garanti dönüşü" yazar, yeni tamir açarken canlı uyarı çıkar. Raporlar'da dönem içindeki garanti dönüşleri, oranı ve önceki tamirde kullanılan parçanın tedarikçisine göre kırılım.
- **Düzeltme — WhatsApp numarası:** Bazı sayfalar numarayı "90" + "05…" diye birleştiriyordu (9005… geçersiz numara; özellikle Bugün sayfası). Numara artık bütün WhatsApp yollarında tek noktada 905… biçimine çevrilir.
- **Cilalar:** Ücret kutusunda "Örn: 4500"; 12 tam sayı kutusunda (adet, miktar, min. stok, taksit, iade adedi) virgülsüz sayı tuş takımı; garanti süresi (ay) penceresi tam sayı; tamirde ücret elle değişince sayfa kaymaz.

## v49 — Ana sayfadaki dolar çevirici kutusu
Üstteki "USD → ₺" çevirici kutusu, bir önceki sürümün "sayı kutusu boş bırakılırsa otomatik 0 olur" kuralına yanlışlıkla takılmıştı: tutar yazıp kutudan çıkınca ya da kutuyu boşaltınca "0"a sabitleniyor, boşken "USD" yazısı görünmüyordu. Bu kutu (hem masaüstü hem telefon görünümü) artık boş kalabiliyor: boşken "USD" placeholder'ı görünür, yazılan tutar kaybolmaz. Başka hiçbir sayı kutusu etkilenmedi.

## v50 — Dövizli alış fiyatının TL karşılığı anında görünür
Alış fiyatı USD ya da EUR girildiğinde, hemen altında "Alış fiyatının TL karşılığı: ₺…" satırı çıkar (güncel kura göre). TRY seçiliyken ya da fiyat boşken satır görünmez. Üç yerde: Envanter > Yeni Ürün, Envanter > Ürünü Düzenle, Alışlar > Tedarikçiden/Müşteriden Alış (ürün satırı).

## v51 — Bugün sayfasına görevler eklendi
"Bugün" sayfasında (Bugün Kimlere Mesaj Atmam Lazım) artık yeni bir grup var: **📝 Bugünün Görevleri**. Görevler sayfasındaki tamamlanmamış görevler, vadesi geçmişse ya da yaklaştıysa burada da görünür:
- Öncelik ne kadar yüksekse o kadar erken uyarır: Yüksek öncelik 3 gün kala, Orta 2 gün kala, Düşük 1 gün kala; vadesi geçmiş görevler önem sırası fark etmeksizin hep görünür.
- Satırda öncelik, kalan/geciken gün sayısı ve atanan kişi yazar; **✅ Tamamlandı** düğmesiyle görev buradan da kapatılabilir (Görevler sayfasına gitmeye gerek yok).
- Görevlerin telefonu olmadığı için bu kartlarda WhatsApp düğmesi çıkmaz (müşteri/tedarikçi kartlarında olduğu gibi kalır).
- Üstte, toplam hatırlatma sayısını gösteren bir rozet eklendi ("N hatırlatma").

## v52 — Teslimde bakiye uyarısı, servis sorgulama, ek ücret onayı, Çıkanlar sekmesi
1. **Teslimde ödenmemiş bakiye uyarısı:** Bir tamiri "Teslim Edildi" yaparken kalan bakiyesi varsa artık sessizce teslim edilmiyor. "💳 Ödeme Al" (tutar girilir, kalan ona göre güncellenir) veya "📒 Cariye İşle ve Teslim Et" (bakiye değişmez, müşteri borcu olarak görünmeye devam eder) seçilmeden teslimat tamamlanmaz. Hem Bugün sayfasındaki "🤝 Teslim edildi" düğmesinde hem Teknik Servis'teki aşama değiştirmede geçerlidir.
2. **Müşterinin kendi kendine servis sorgulaması:** Yeni, girişsiz sayfa: `/servis-sorgula`. Müşteri servis/tamir numarası + telefon numarasının son 4 hanesini girerek cihazının durumunu, ücretini ve ödeme durumunu görebilir ("ne zaman hazır olacak" aramalarını azaltmak için). Bağlantı, teslim alma belgesine ve cihaz alındığında gönderilen WhatsApp mesajına otomatik eklenir. **Supabase'de `supabase-repair-public-lookup-migration.sql` dosyasını çalıştırmanız gerekir** (yeni bir okuma fonksiyonu ekler, mevcut veriye dokunmaz).
3. **Ek ücret onayı:** Tamir sırasında beklenmeyen bir ek ücret çıkarsa, Teknik Servis > tamir kartı > "➕ Ek Ücret Onayı" bölümünden tutar ve sebep girilip WhatsApp ile müşteriden onay istenebilir. Müşteri EVET/HAYIR yazınca durum "✅ Müşteri Onayladı" / "❌ Reddetti" ile işaretlenir; onaylanmadan tutar tamir ücretine eklenmez.
4. **Envanter'de "Çıkanlar" sekmesi:** İade edilen ya da elden çıkarılan (hurda, kayıp, hasarlı vb.) ürünler artık "🗑️ Çıkar" ile ayrı bir sekmeye taşınabilir (ürün silinmez, sebep ve tarihle birlikte görünür, istenirse "↩️ Geri Al" ile aktif listeye döner). Çıkanlar, kritik stok uyarılarına ve stok değeri toplamlarına dahil edilmez.

## v53 — Yedek hatırlatma düzeltmesi, Personel menüden kaldırıldı, Sistem bilgileri, GERÇEK telefon bildirimi
1. **"Yedek aldım ama hâlâ yedek al diyor" düzeltildi:** Kök neden bulundu — eski bir güvenlik güncellemesi (v5), o sırada sadece "firma ayarları" için kullanılan `app_settings` tablosuna yazmayı yanlışlıkla **sadece Yönetici** ile sınırlamıştı. Bu tablo artık (v48'den beri) son yedek tarihi, stok istisnaları, "Çıkanlar" listesi gibi paylaşılan durumlar için de kullanılıyor ve yazma hatası **sessizce** yutuluyordu. **Supabase'de `supabase-app-settings-yazma-onar.sql` çalıştırmanız gerekiyor.** Ayrıca: yedek alınca hatırlatma şeridi artık anında güncelleniyor (sayfayı yenilemeden), ve kayıt başarısız olursa artık sessiz kalmayıp uyarı gösteriliyor.
2. **Personel sayfası menüden kaldırıldı:** Sol menüde artık görünmüyor (istek üzerine; kodu ve verisi silinmedi, ileride geri eklenebilir).
3. **Ayarlar > Sistem sekmesi gerçek bilgi gösteriyor:** "Kullanıcılar" sekmesi kaldırıldı (gereksiz). "Sistem Bilgileri" artık sabit/eski yazı ("v1.0.0", "04.08.2026") değil — gerçek sürüm numarasını, bu sürümün yayın tarihini ve **son yedeğin tarih/saatini** otomatik gösteriyor; her yeni sürümde otomatik güncellenir.
4. **Telefona GERÇEK bildirim (Web Push):** Ayarlar > Sistem'de yeni "📱 Telefonuma Bildirim Aç" düğmesi. Açılınca, Bugün sayfasındaki hatırlatmalar (teslim bekleyen cihazlar, parça bekleyenler, vadesi gelen görevler, bugünkü randevular) için **günde bir kez**, uygulama kapalıyken bile telefona gerçek bir bildirim düşer. **Kurulum gerektirir** (bkz. BENİ-OKU.txt — Supabase'de yeni bir tablo + Vercel'de 4 ortam değişkeni eklemeniz gerekiyor). **Önemli sınır:** Vercel'in ücretsiz planında bu kontrol günde sadece 1 kez (yaklaşık sabah 09:00, dakikası garanti değil) çalışabiliyor — anlık ya da günde birden çok bildirim için Vercel planının yükseltilmesi gerekir. iPhone'da çalışması için uygulamanın "Ana Ekrana Ekle" ile eklenmiş olması şart (Safari sekmesinde çalışmaz — bu Apple'ın kısıtlaması, uygulamadan kaynaklanmıyor).

## v54 — Yedek kaydetme hatasının GERÇEK sebebi artık görünüyor
`supabase-app-settings-yazma-onar.sql` çalıştırıldıktan SONRA bile "Yedeği İndir" düğmesi hâlâ "yetki sorunu" uyarısı veriyorsa, bu uyarı metni aslında **tahmindi** — gerçek hatayı göstermiyordu, her başarısızlıkta hep aynı sabit yazıyı gösteriyordu. v54'te bu düzeltildi: artık Supabase'den dönen **gerçek hata metni** uyarının içinde gösteriliyor (örn. "Hata: ..."). Bu sayede sorunun RLS/yetki mi, yanlış Supabase projesi mi (Vercel'deki ortam değişkenleri SQL'i çalıştırdığınız projeyle eşleşmiyor olabilir), yoksa başka bir şey mi olduğu anlaşılabilecek. **Bu yama yüklendikten sonra "Ayarlar > Yedekle > Yedeği İndir" düğmesine tekrar basın ve çıkan (varsa) kırmızı uyarının TAM metnini gönderin** — asıl düzeltme bu bilgiye göre yapılacak.

## v55 — Ana sayfadaki "Şimdi yedekle" butonu hiçbir mesaj göstermiyordu
Asıl kullanılan buton bu çıktı: Ana sayfanın üstündeki turuncu "Son yedek X gün önce alındı" şeridindeki **"Şimdi yedekle"** butonu, Ayarlar sayfasındaki butondan tamamen **ayrı bir koddu** (`components/AppBanners.tsx`) ve v54'teki düzeltme oraya hiç uygulanmamıştı — ne başarı ne hata mesajı gösteriyordu, sadece arka planda (görünmeyen) konsola yazıyordu. "Yedek aldım ama hiç almamışım gibi davranıyor, hiç bildirim çıkmıyor" sorununun gerçek sebebi buydu. v55'te bu şeride de yeşil/kırmızı, gerçek hata metinli bir mesaj eklendi — artık o buton da Ayarlar sayfasındaki gibi davranıyor.

## v56 — Zayıf 4G sinyalinde "Load failed" hatasına otomatik tekrar deneme
v55'teki gerçek hata mesajı sayesinde asıl sorun ortaya çıktı: RLS/yetki sorunu değil, **"TypeError: Load failed"** — yani yedek tarihini kaydetme isteği ağ seviyesinde (özellikle zayıf 4G sinyalinde) yarıda kesiliyordu. Kullanıcının Wi-Fi'ye erişimi olmadığından bu sorunu ağ tarafında test edemedik; bunun yerine kod tarafında **otomatik tekrar deneme** eklendi: yazma isteği ağ hatasıyla (Supabase'den düzgün bir hata dönmeden) başarısız olursa, kısa aralıklarla (0.7sn, 1.4sn) toplam 3 kez otomatik tekrar denenir — kullanıcının tekrar tekrar butona basmasına gerek kalmadan, geçici sinyal kopukluklarını kendiliğinden aşar. Supabase'den gerçek bir hata (örn. yetki) dönerse tekrar denenmez, hemen gösterilir.

## v57 — "Load failed" hatasının GERÇEK sebebi: işlem sırası
v56'daki otomatik tekrar deneme de aynı hatayı verdiğinden (3 denemenin HEPSİ aynı anda başarısız oluyordu), bu rastgele bir sinyal kopukluğu değil, **her seferinde aynı anda** olan bir şeydi. Asıl sebep bulundu: yedekleme kodu önce tüm veriyi indirip dosya olarak kaydediyordu (bu iPhone'da "Dosyalara Kaydet" ekranını açıyor), SONRA yedek tarihini kaydetmeye çalışıyordu. Ama "Dosyalara Kaydet" ekranı açılırken Safari sayfası arka plana düşüyor ve iOS tam o anda devam eden ağ isteklerini kesiyor — yedek tarihi isteği her seferinde bu yüzden "Load failed" ile başarısız oluyordu. **Çözüm: sıra tersine çevrildi** — artık ÖNCE yedek tarihi kaydediliyor (sayfa hâlâ tam önde, arka plana düşmemişken), SONRA dosya indiriliyor. Hem Ayarlar sayfasındaki "Yedeği İndir" hem ana sayfadaki "Şimdi yedekle" düzeltildi.

## v58 — Claude test raporundan: teslim uyarısı atlanabiliyordu, tamamlanma tarihi temizlenmiyordu
Yaptırılan uçtan uca testte bulunan 2 gerçek hata düzeltildi:
1. **Üstteki eski "Durum" seçicisi (Bekliyor/Devam Ediyor/Tamamlandı) ödenmemiş bakiye uyarısını atlıyordu.** v52'de eklenen uyarı yalnızca "Servis Aşaması" seçicisindeki (Teslime Hazır → Teslim Edildi) geçişte çalışıyordu; aynı karta sağ üstte duran eski "Durum" menüsünden doğrudan "Tamamlandı" seçilirse bakiye kontrol edilmeden sessizce teslim edilmiş gösteriliyordu. Artık her iki yoldan da (hangisiyle "Teslim Edildi" aşamasına geçilirse geçilsin) aynı uyarı/ödeme penceresi çıkıyor.
2. **Tamamlandı'dan geri alınınca "Tamamlanma" tarihi temizlenmiyordu.** Bir tamiri "Tamamlandı" yapıp sonra "Bekliyor"a geri alınca, eski tamamlanma tarihi kayıtta kalmaya devam ediyordu ve bu, herkese açık servis sorgulama sayfasında yanlışlıkla görünebiliyordu. Artık durum "Tamamlandı" dışına alındığında tamamlanma tarihi de temizleniyor.

Ayrıca: Ayarlar sayfasındaki yedek başarı mesajı, ana sayfadaki ile aynı metne ("✅ Yedek indirildi ve kaydedildi.") getirildi — ikisi farklı yazıyordu.

## v59 — Servis sorgulama linki artık HER WhatsApp mesajında
Daha önce servis sorgulama linki (`/servis-sorgula`) yalnızca cihaz "Bekliyor" aşamasındayken gönderilen "teslim alındı" WhatsApp mesajına ekleniyordu. Artık tamirin hangi aşamada olduğuna bakılmaksızın (Bekliyor / Devam Ediyor / Tamamlandı) WhatsApp düğmesine her basıldığında mesajın sonuna otomatik ekleniyor — müşteri hangi mesajı alırsa alsın tek tıkla kendi durumunu sorgulayabiliyor, ayrıca elle link göndermeye gerek kalmıyor.

## v60 — Bağımsız AI denetim raporundan: yedekleme, push bildirim, tedarikçi ödemesi ve güvenlik düzeltmeleri
Yusuf'un ERP'yi başka bir yapay zekaya kod denetimi için gönderip bulduğu sorunlar, GERÇEK kodla tek tek karşılaştırılıp doğrulandı (bazı maddeler hayaliydi, elendi); doğrulanan 🔴 kritik ve 🟠 yüksek önemdeki sorunlar bu sürümde düzeltildi:

**1) Yedekleme eksik tablolarla "başarılı" görünüyordu (🔴 kritik).** `lib/backup.ts`'teki geri yüklenebilir tablo listesinde kasa sayımları (`cash_counts`), gelecek ödeme takvimi (`scheduled_payments`), müşteri/tedarikçi borç kapatma indirimleri (`settlement_discounts`), firma ayarları (`app_settings`) ve işlem geçmişi (`activity_log`) hiç yoktu — bu veriler yedek dosyasına girmiyordu. Ayrıca bir tablo çekilirken hata olursa sadece konsola yazılıp dosya yine "başarılı" şekilde iniyordu. Artık: (a) bu 5 tablo da yedeğe/geri yüklemeye eklendi, (b) herhangi bir tablo okunamazsa yedek EKSİK sayılır, ne kayıt ne indirme yapılır — açık bir hata mesajıyla hangi tabloların okunamadığı gösterilir.

**2) Yedekte aynı veriler gereksiz yere iki kez çekiliyordu (🟡 orta).** `exportBackup()` önce 13 ayrı fonksiyonla "insan tarafından okunabilir" bir veri seti topluyor, sonra geri yükleme için kullanılan ham tablo verisini TEKRAR çekiyordu. Geri yükleme hiçbir zaman ilk veri setini okumuyordu — tamamen gereksiz ağ trafiğiydi. Kaldırıldı; artık tek bir veri turu var.

**3) Günlük bildirim (push) servisi muhtemelen hiçbir zaman gerçek veri görmüyordu (🔴 kritik, en önemli bulgu).** Cron rotası (`app/api/cron/push-digest/route.ts`) tarayıcıdaki aynı "anon" (herkese açık) anahtarı kullanıyordu. Ama tamirler/görevler/randevular gibi tüm iş tabloları SADECE giriş yapmış kullanıcıya açık (RLS). Cron'un gerçek bir oturumu olmadığından bu sorgular muhtemelen HER ZAMAN sessizce boş sonuç dönüyordu (RLS hata vermez, 0 satır döner) — yani günlük bildirim özeti büyük olasılıkla hiçbir zaman gerçek bir hatırlatma görmedi. **Çözüm:** cron artık sadece sunucuda saklanan, RLS'i atlayan bir servis anahtarıyla (`SUPABASE_SERVICE_ROLE_KEY`) çalışıyor (`lib/supabaseAdmin.ts` — bu anahtar asla tarayıcı koduna girmez). Ayrıca `CRON_SECRET` artık ZORUNLU: tanımlı değilse istek reddedilir (önceden tanımsızsa kontrol tamamen atlanıyordu, rota dışarıdan kimliksiz tetiklenebiliyordu).
**YAPMANIZ GEREKEN (tek seferlik):** Supabase Dashboard > Settings > API > "service_role" anahtarını kopyalayıp Vercel'e `SUPABASE_SERVICE_ROLE_KEY` adıyla ortam değişkeni olarak ekleyin (bu anahtarı asla paylaşmayın, tüm veritabanına sınırsız erişim verir). `CRON_SECRET` zaten varsa dokunmanıza gerek yok.

**4) Push bildirim abonelikleri herkese açık okunabiliyordu (🔴 kritik).** `push_subscriptions` tablosundaki SELECT izni giriş YAPMAMIŞ ziyaretçilere de açıktı (bildirim uç noktası + şifreleme anahtarları herkese görünüyordu), silme izni de tüm personele açıktı (biri başkasının aboneliğini silebilirdi). `supabase-push-subscriptions-guvenlik-onar.sql` ile: okuma artık sadece giriş yapmış personele açık (cron artık servis anahtarıyla okuyor, anon'a ihtiyacı yok); her abonelik artık hangi personele ait olduğunu bilen bir `user_id` taşıyor ve silme sadece kendi aboneliğiyle sınırlı.

**5) Servis sorgulama sayfası gereğinden fazla veri döndürüyordu (🔴 kritik).** `/servis-sorgula` (servis no + telefonun son 4 hanesiyle, giriş gerektirmeyen sorgulama) ekranda göstermediği halde tam telefon numarası, IMEI, iç notlar ve müşteri kodunu da ağ yanıtında döndürüyordu. `supabase-servis-sorgula-veri-azalt.sql` ile fonksiyon artık SADECE ekranda gösterilen alanları döndürüyor. (QR kodla açılan `/repair-status/[id]` sayfası BİLEREK değiştirilmedi — o sayfa bu bilgileri gerçekten gösteriyor ve QR linkini tahmin etmek pratik olarak mümkün değil.)

**6) Giriş sonrası yönlendirmede açık (🟠 yüksek).** Giriş formundaki `?redirect=` parametresi sadece `/` ile başlıyor mu diye bakıyordu; `//kotu-site.com` gibi adresler de bu şartı geçip kullanıcıyı giriş yaptıktan sonra dış bir siteye yönlendirebilirdi. Artık `//` veya `/\` ile başlayan adresler de reddediliyor.

**7) Tedarikçiye ödeme tek işlemde tamamlanmıyordu (🔴 kritik).** Birden fazla alışa dağıtılan bir tedarikçi ödemesinde her alış ayrı ayrı güncelleniyor, genel ödeme kaydı ve kasa gideri de ayrı ayrı yazılıyordu — bağlantı yarıda kesilirse (örn. zayıf sinyal) borç ve kasa tutarsız kalabiliyordu. Artık hepsi `apply_supplier_payment` adlı TEK bir veritabanı işleminde yapılıyor (`supabase-tedarikci-odeme-atomik.sql`): biri başarısız olursa hiçbiri kaydedilmez. Tek bir alışa yapılan ödeme de (kasaya gider → alış güncelleme sırası tersti) aynı şekilde atomik hale getirildi. **Bu SQL dosyası çalıştırılmazsa uygulama hâlâ çalışır** (eski, atomik olmayan yönteme otomatik geri döner) ama güvenlik iyileştirmesinden faydalanmak için çalıştırılması önerilir.

**8) Küçük düzeltmeler:**
- iPhone'da ekran yakınlaştırma (zoom) kapalıydı (`maximumScale: 1`, `userScalable: false`) — kaldırıldı, artık kullanıcılar yazıları büyütebilir.
- IMEI doğrulaması sadece Teknik Servis ekranında vardı; artık Envanter (yeni ürün, düzenleme, alış formu) ve Satış (takas) ekranlarındaki IMEI alanlarında da "15 haneli olmalı" uyarısı gösteriliyor (kayıt engellenmiyor, sadece uyarılıyor — Envanter'deki "IMEI / Seri No" alanı harf içeren gerçek seri numaralarını da kabul ettiği için sadece tamamen rakamsal ama hatalı uzunluktaki girişlerde uyarı çıkıyor).
- Kullanılmayan eski yetki kontrolü `components/PermissionGuard.tsx` silindi (hiçbir sayfa kullanmıyordu, güncel sayfalar `usePageAccess()` kullanıyor).

**YENİ SQL DOSYALARI (bu sırayla çalıştırın):**
1. `supabase-tedarikci-odeme-atomik.sql`
2. `supabase-servis-sorgula-veri-azalt.sql`
3. `supabase-push-subscriptions-guvenlik-onar.sql` (SUPABASE_SERVICE_ROLE_KEY'i Vercel'e ekledikten SONRA çalıştırın)

**Bu sürümde BİLEREK yapılmayanlar** (denetim raporunda vardı ama ayrı bir karar/daha büyük iş gerektiriyor, istersen sonraki sürümde ele alırız): resmî e-Fatura/e-Arşiv entegrasyonu, servis sorgulama sayfasına deneme sayısı sınırı (rate limit), WhatsApp şablonlarının cihazlar arası ortak (Supabase'de) saklanması, PWA'nın çevrimdışı iş verisi önbellekleme — bu son ikisi raporun kendisinde de "bilinçli tasarım sınırı" olarak not edilmişti.

## v61 — SQL hatası düzeltmesi + "Çıkanlar" (iade) ürünler hâlâ seçilebiliyordu
**1) `supabase-servis-sorgula-veri-azalt.sql` hata veriyordu.** Postgres, dönüş kolonları değişen bir fonksiyonu `create or replace` ile güncelletmiyor ("cannot change return type of existing function"). Dosyaya önce `drop function if exists get_repair_public_by_code(text, text);` eklendi — artık hatasız çalışıyor.

**2) Envanterde bir ürün "Çıkanlar"a (iade/hurda/kayıp/hasarlı) taşındığında, Teknik Servis ve Satış ekranlarında hâlâ seçilebiliyordu.** "Çıkanlar" özelliği tasarım gereği ürünü SİLMİYOR, sadece aktif listeden gizliyor (istenirse "Geri Al" ile geri dönüyor) — bu yüzden ürünün stok adedi değişmiyor. Ama bu gizleme sadece Envanter sayfasının kendi ekranında uygulanıyordu; Teknik Servis'teki "Parça seç" listesi, Satış'taki ürün listesi ve kritik stok bildirimleri envanterin TAMAMINI (çıkarılanlar dahil) görüyordu. Yani "iade ettim" dediğiniz bir parça hâlâ bir tamire eklenebiliyor, hâlâ satılabiliyordu.
**Düzeltildi:** `lib/inventory.ts`'e eklenen `fetchSelectableInventory()` artık "Çıkanlar"a taşınmış ürünleri otomatik olarak dışarıda bırakıyor; Teknik Servis parça seçimi, Satış ürün seçimi ve kritik stok bildirimleri artık bu fonksiyonu kullanıyor.
Ayrıca Envanter > Çıkanlar sekmesindeki görünüm netleştirildi: artık düzenlenebilir +/- stok sayacı ve "uyarı aç/kapat" düğmesi gösterilmiyor (kafa karıştırıyordu — "hâlâ stokta 1 adet var" izlenimi veriyordu); bunun yerine sade bir "Çıkarıldığında stok: N (bu ürün artık tamir/satışta seçilemez)" yazısı gösteriliyor. Ürünün gerçek adedi silinmiyor — "Geri Al" dediğinizde aynı adetle aktif listeye döner.

**3) Servis sorgulama sayfasındaki yanlış örnek metin düzeltildi.** `/servis-sorgula` sayfasında "Servis / Tamir No" kutusunun altında "Örn: TMR-0007" yazıyordu — ama sizin kodlarınız "YTT-" ile başlıyor (TMR hiç kullanılmıyor), bu yüzden müşteriler yanlış formatta girip "bulunamadı" hatası alabiliyordu. Artık "Örn: YTT-0007" yazıyor.

## v62 — İade edilen üründe "para ne oldu?" sorusu eklendi

Önceki sürümde bir ürünü "Çıkar" deyip sebep olarak "iade" yazdığınızda, ürün sadece Çıkanlar'a taşınıyordu — ama iadenin karşılığında ne olduğu (para mı alındı, tedarikçi cari hesabına mı yazıldı, yoksa ürün mü değişti) hiçbir yerde kayıt altına alınmıyordu. Artık:

**Sebep olarak "iade" yazıldığında** (büyük/küçük harf önemli değil — "iade", "İade ettim" vb. hepsi yakalanır) bir pencere açılıyor ve 4 seçenek sunuluyor:
- **💵 Nakit iade alındı** — tutar girilir, kaydedildiğinde otomatik olarak kasaya "Tedarikçi İadesi" geliri olarak işlenir (Kasa/Finans sayfasında görünür).
- **📒 Tedarikçi cari alacağına yazıldı** — tutar ve tedarikçi adı girilir (ürünün kayıtlı tedarikçisi otomatik doluyor). Kasaya hiçbir şey yazılmaz (gerçek para hareketi yok); bunun yerine tedarikçinin bize olan borcu bu kadar azalır. Tedarikçiler sayfasında zaten var olan "Tedarikçilerden Alacağımız (Fazla Ödeme)" kartında otomatik görünür.
- **🔄 Ürün değişimi yapıldı** — finansal bir kayıt oluşturmaz (gerçek para/borç hareketi yok); yerine gelen ürünü normal şekilde (Toplu Alış / Yeni Ürün) envantere eklemeniz yeterli. Fiyat farkı varsa not alanına yazabilirsiniz.
- **➖ Belirtmek istemiyorum / Diğer** — hiçbir finansal kayıt oluşturmaz, sadece not düşülür.

Her ürün için tutar alanı, varsa ürünün alış fiyatı ve kuruyla otomatik önceden dolduruluyor (değiştirilebilir). Seçilen sonuç ve tutar, Envanter > Çıkanlar sekmesinde ürünün yanında ("💵 Nakit iade alındı (₺1.250)" gibi) görünüyor, böylece hangi iadenin parasının alınıp hangisinin tedarikçi cari alacağına yazıldığı tek bakışta anlaşılıyor.

"iade" dışındaki sebepler (hurda, kayıp, hasarlı vb.) eskisi gibi çalışmaya devam ediyor — sadece sebep sorulup ürün Çıkanlar'a taşınıyor, ekstra soru çıkmıyor.

Yeni bir SQL dosyası GEREKMİYOR — mevcut tedarikçi ödemeleri (`supplier_payments`) ve kasa (`transactions`) tabloları kullanılıyor.

**Sonucu hemen bilmiyorsanız:** "➖ Belirtmek istemiyorum / Diğer"i seçip ürünü yine de Çıkanlar'a taşıyabilirsiniz — henüz hiçbir finansal kayıt oluşmaz. Sonuç netleşince (para geldi, cariye yazıldı vb.) Envanter > Çıkanlar sekmesinde o ürünün yanındaki **"📝 İade Sonucu"** düğmesiyle aynı pencereyi tekrar açıp sonucu girebilir ya da daha önce girdiğiniz bir sonucu düzeltebilirsiniz. Bir iade için kasaya/tedarikçi carisine zaten bir kayıt yazıldıysa, sonradan sadece notu/tutarı düzeltmek o kaydı İKİNCİ kez oluşturmaz — sadece Çıkanlar'daki bilgi güncellenir.

## v63 — "Yetki kontrol ediliyor..." ekranda asılı kalabiliyordu

Her sayfanın açılışında arka planda çalışan yetki kontrolü (`usePageAccess`), geçerli bir giriş yapılıp yapılmadığını ve rolün/izinlerin güncel olup olmadığını Supabase'den doğruluyor. Bu kontrol normalde göz açıp kapayana kadar bitiyor, ama zayıf/aksayan bir internet bağlantısında Supabase'e giden istek hata bile VERMEDEN hiç cevap vermeyebiliyordu — bu durumda kontrol sonsuza kadar bekliyor, ekran "Yetki kontrol ediliyor..." yazısında donmuş kalıyordu (sayfayı yenilemek dışında çıkış yolu yoktu).

**Düzeltildi:** Kontrol artık en fazla 6 saniye bekliyor. Bu süre içinde Supabase'den cevap gelmezse, cihazda zaten kayıtlı olan (bir önceki başarılı girişten kalma) rol/izin bilgisiyle devam ediliyor — ekran takılı kalmıyor. İnternet tamamen yoksa zaten eskiden beri olduğu gibi yerel bilgiyle çalışmaya devam ediyor; bu sadece "yavaş/yarım cevap veren bağlantı" durumundaki donmayı ortadan kaldırıyor. Yeni bir SQL dosyası veya kurulum adımı gerekmiyor, sadece kod güncellemesi.
