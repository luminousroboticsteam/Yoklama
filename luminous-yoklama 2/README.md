# Luminous Yoklama & Mazeret Sistemi

> ## ⚠️ Sürüm 2.0'a geçiş — önce bunu oku
>
> Zaten 1.x kurulu ise sırayla:
> 1. GitHub'a bu paketin dosyalarını yükle (üzerine yazar).
> 2. Apps Script'te `backend/Code.gs` içeriğini yapıştır, kaydet.
> 3. **`guncellemeyiYap` fonksiyonunu bir kez çalıştır.** Yeni sütunları ekler,
>    üyelere kullanıcı adı atar, çalışmalara mazeret son tarihi yazar.
>    **Hiçbir hesap, üye veya kayıt silinmez.**
> 4. **Dağıt → Dağıtımları yönet → kalem → Sürüm: Yeni sürüm → Dağıt.**
>
> Mevcut admin ve yönetici hesapların aynen kalır, yeniden atamana gerek yoktur.


Luminous Robotik Takımı (FRC 9233) için yoklama takibi ve mazeret bildirim sistemi.
INTO Manchester'daki Compass sistemine benzer şekilde çalışır.

**Maliyet: 0 TL.** Kredi kartı, sunucu kirası veya ek hesap gerekmez.
Sadece bir Google hesabı ve bir GitHub hesabı yeter.

---

## Nasıl çalışıyor?

| Katman | Nerede | Ne yapıyor |
|---|---|---|
| **Arayüz** | GitHub Pages | Siteyi gösterir (HTML/CSS/JS) |
| **Arka uç** | Google Apps Script | Giriş, yetki, hesaplama, e-posta |
| **Veritabanı** | Google Sheets (Drive'da) | Üyeler, çalışmalar, yoklama, mazeretler |
| **E-posta** | Gmail (MailApp) | Mazeret bildirimi + onay/red linkleri |

Supabase/Firebase gibi servislerden farkı: proje kullanılmadığında **askıya alınmaz**,
veriler kendi Drive'ında durur ve istediğin an Sheet'i açıp elle de bakabilirsin.

---

## Yetki kademeleri

| | Admin | Yönetici | Kaptan | Üye |
|---|:---:|:---:|:---:|:---:|
| Yetkili atama / çıkarma | ✓ | — | — | — |
| Takım ayarları, haftalık program | ✓ | — | — | — |
| Üye ekleme / silme / şifre verme | ✓ | ✓ | — | — |
| Yoklama alma (var / yok / mazeretli) | ✓ | ✓ | — | — |
| Mazeret onaylama / reddetme | ✓ | ✓ | — | — |
| Takvime çalışma ve program ekleme | ✓ | ✓ | ✓ | — |
| Kendi katılımını görme, mazeret bildirme | — | — | opsiyonel | ✓ |

Takımdaki karşılıkları: **Admin** = mentorlar, **Yönetici** = takım kaptanları,
**Kaptan** = bölüm şefleri, **Üye** = takım üyeleri.

Kaptanlar varsayılan olarak yalnızca takvim ve program atar. Admin dilerse tek tek
"katılım takibi"ni açar; o zaman kaptan kendi katılım yüzdesini görür ve mazeret bildirebilir.

### Katılım kuralı

1. Yetkili **var** işaretlediyse → **var** (mazeret olsa bile bozulmaz)
2. Mazeret **onaylandıysa** → **mazeretli** (katılım oranını düşürmez)
3. Mazeret **reddedildiyse**, bekliyorsa veya hiç bildirilmediyse → **yok**
4. Henüz gerçekleşmemiş çalışmalar orana katılmaz

### Mazeret süresi

Her çalışmanın **kendi son bildirim tarihi** vardır — "çalışmadan X saat sonra" değil,
"şu gün şu saate kadar". Çalışma takvime eklendiği anda pencere açılır, yani üyeler
**ileri tarihli mazeret** de bildirebilir (üç hafta sonraki doktor randevusu gibi).
Yeni çalışma eklerken son tarih, bitişten varsayılan saat sonrası olarak önerilir;
istediğin gibi değiştirebilirsin.

### Saat dilimi

Saatler **herkesin kendi tarayıcısının saat dilimine** göre gösterilir. Türkiye'deki üye
16:30 görürken İngiltere'deki mentor aynı çalışmayı 13:30 görür — aynı an, farklı gösterim.
Takımın saat diliminden farklı bir yerdeysen panelde küçük bir not çıkar.

### Takvim

Üye ve yetkili panellerinde telefon takvimi gibi **aylık ızgara** vardır: aylar arasında
gezinir, güne tıklayınca o günün çalışmalarını görürsün. Renkler katılım durumunu gösterir
(yeşil katıldın, sarı mazeretli, kırmızı gelmedin, mor yaklaşan).

### Giriş

Tek giriş alanı: **e-posta veya kullanıcı adı** + şifre. Üye eklerken kullanıcı adı
otomatik üretilir (ör. `ahmet.yilmaz`), istersen elle de verebilirsin.
Admin ve yönetici girişi ana ekranın sağ alt köşesindeki butondan ayrı sayfada açılır.

### Bildirimler

Tek tek eklenen çalışmalarda e-postası kayıtlı üyelere bildirim maili gider.
Programdan toplu üretimde gönderilmez — Gmail'in günlük 100 alıcı sınırını zorlamamak için.

### Katılım barı

Hem üye panelinde hem yönetici panelindeki üye tablosunda katılım, tek bir toplam yüzde
yerine **üç renkli yığılmış bar** olarak gösterilir. Üç dilim birlikte %100 eder:

| Renk | Anlamı | Hesap |
|---|---|---|
| 🟢 Yeşil | Katıldığın çalışmalar | `var ÷ toplam` |
| 🟡 Sarı | Mazereti onaylanıp gelmediğin çalışmalar | `mazeretli ÷ toplam` |
| 🔴 Kırmızı | Mazeretsiz gelmediğin çalışmalar | `yok ÷ toplam` |

Ayrıca **"Mazeretler hariç katılım oranı"** da ayrı bir kutuda gösterilir:
`var ÷ (var + yok)` — mazeretli çalışmalar paydadan düşer.

---

## KURULUM

Toplam süre: yaklaşık 15 dakika. Sırayla yap.

### 1. Adım — Google Apps Script projesini oluştur

1. [script.google.com](https://script.google.com) adresine git, Google hesabınla giriş yap.
2. **Yeni proje** de. Projeye `Luminous Yoklama` adını ver.
3. Açılan `Kod.gs` / `Code.gs` dosyasındaki her şeyi sil.
4. Bu depodaki **`backend/Code.gs`** dosyasının tamamını kopyalayıp oraya yapıştır.

### 2. Adım — Kendi bilgilerini gir

Yapıştırdığın kodun en üstündeki `SETUP` bloğunu doldur:

```javascript
var SETUP = {
  TAKIM_ADI:     'Luminous Robotik Takımı',
  ADMIN_AD:      'Doruk',
  ADMIN_SOYAD:   'Gökçe',
  ADMIN_EPOSTA:  'senin.adresin@gmail.com',   // ← mazeret mailleri buraya gelir
  ADMIN_SIFRE:   'guclu-bir-sifre-yaz',       // ← admin giriş şifren
  SAAT_DILIMI:   'Europe/Istanbul',
  MAZERET_PENCERE_SAAT: 2,
  SITE_ADRESI:   ''                            // şimdilik boş bırak, 6. adımda dolduracağız
};
```

Haftalık program zaten Pazartesi ve Cuma 16:30–17:30 olarak ayarlı.
Değiştirmek istersen hemen altındaki `VARSAYILAN_PROGRAM` listesini düzenle
(`gun`: 1 = Pazartesi … 7 = Pazar). Bunu sonradan panelden de değiştirebilirsin.

Kaydet (**Ctrl+S**).

### 3. Adım — Kurulumu çalıştır

1. Üstteki fonksiyon listesinden **`kurulumuYap`** seç, **Çalıştır**'a bas.
2. Google izin isteyecek: **İzinleri İncele → hesabını seç → Gelişmiş → (güvenli olmayan) projeye git → İzin ver**.
   (Bu uyarı normaldir; kendi yazdığın betiği kendi hesabında çalıştırdığın için çıkar.)
3. Alt paneldeki kayıtta veritabanı dosyasının bağlantısı görünecek.
   Drive'ında **"Luminous Robotik Takımı — Yoklama Veritabanı"** adlı Sheet oluşmuş olacak.

### 4. Adım — Web uygulaması olarak yayınla

1. Sağ üstten **Dağıt → Yeni dağıtım**.
2. Dişli simgesi → tür olarak **Web uygulaması** seç.
3. Ayarlar:
   - **Yürüten:** Ben (kendi hesabım)
   - **Erişimi olan:** **Herkes** ← bu çok önemli, yoksa site bağlanamaz
4. **Dağıt** de ve çıkan **`.../exec`** ile biten adresi kopyala.

> Kodda değişiklik yaparsan her seferinde **Dağıt → Dağıtımları yönet → kalem simgesi → Sürüm: Yeni sürüm → Dağıt** yapman gerekir.

### 5. Adım — Siteyi GitHub'a yükle (sürükle-bırak, terminal gerekmez)

**5.1 — Zip'i çıkar.** `luminous-yoklama-site.zip` dosyasını bilgisayarında aç.
İçinden `luminous-yoklama` klasörü çıkacak. Bu klasörü aç; içinde
`index.html`, `panel.html`, `uye.html`, `assets`, `backend`, `README.md` göreceksin.

**5.2 — GitHub'da depo aç.**
1. [github.com](https://github.com) → giriş yap.
2. Sağ üstteki **+** → **New repository**.
3. *Repository name*: `luminous-yoklama`
4. **Public** seçili olsun (GitHub Pages ücretsiz planda public depo ister).
5. *Add a README file* kutusunu **işaretleme**.
6. **Create repository**.

**5.3 — Dosyaları sürükle-bırak.**
1. Açılan sayfada **uploading an existing file** bağlantısına tıkla.
   (Göremezsen: **Add file → Upload files**.)
2. Bilgisayarında `luminous-yoklama` klasörünü aç, **içindeki her şeyi seç**
   (Windows: `Ctrl+A`, Mac: `Cmd+A`) ve tarayıcıdaki yükleme alanına **sürükle bırak**.
   > ⚠️ Klasörün kendisini değil, **içindekileri** sürükle. `index.html` deponun ana
   > dizininde durmalı, `luminous-yoklama/index.html` şeklinde değil.
3. `assets` ve `backend` klasörleri de otomatik yüklenir.
4. Alttaki **Commit changes** butonuna bas.

> `.nojekyll` dosyası gizli olduğu için görünmeyebilir — sorun değil, olmasa da çalışır.

**5.4 — GitHub Pages'i aç.**
1. Depoda üstteki **Settings** sekmesi.
2. Sol menüden **Pages**.
3. *Source*: **Deploy from a branch**
4. *Branch*: **main**, klasör: **/ (root)** → **Save**.
5. 1–2 dakika bekle, sayfayı yenile. Üstte yeşil kutuda siten görünecek:
   `https://KULLANICI-ADIN.github.io/luminous-yoklama/`

**5.5 — Sonradan dosya değiştirmek istersen:** depoda dosyaya tıkla →
sağ üstteki kalem simgesi → düzenle → **Commit changes**. Site 1 dakika içinde güncellenir.

### 6. Adım — Siteyi arka uca bağla

1. Depodaki **`assets/config.js`** dosyasını düzenle:

```javascript
window.LUMINOUS_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycb..../exec',   // ← 4. adımdaki adres
  TAKIM_ADI: 'Luminous Robotik Takımı',
  TAKIM_KODU: 'FRC 9233'
};
```

2. Siteye gir, **Yetkili Girişi**'nden admin e-postan ve şifrenle giriş yap.
3. **Ayarlar** sekmesinde *Site adresi* alanına GitHub Pages adresini yaz ve kaydet
   (e-postalardaki "Panele git" bağlantısı bunu kullanır).

Kurulum bitti. 🎉

---

## Kullanım

### İlk iş: yöneticileri ve üyeleri ekle

1. **Yöneticiler** sekmesinden yöneticileri ata (ad, soyad, e-posta, şifre).
   Yetkiliye otomatik bilgilendirme maili gider; şifresini sen iletirsin.
2. **Üyeler** sekmesinden takım üyelerini ekle. Her üyeye kendi şifresini ver.
   E-posta girersen mazeret sonucu üyeye otomatik bildirilir.
3. **Takvim** sekmesinden *Programdan otomatik üret* ile sezon boyunca
   tüm Pazartesi/Cuma çalışmalarını tek seferde oluştur.

### Her çalışma sonrası

**Yoklama** sekmesinde çalışmayı seç, üyeleri **Var / Yok / Mazeretli** olarak işaretle.
Kaydet butonu yok — her tıklama anında kaydedilir.

### Mazeret akışı

1. Üye, çalışma bitiminden **2 saat** içinde mazeretini girer.
2. Mazeret e-postası, e-postası kayıtlı **tüm aktif yetkililere** gider.
3. Yetkili, maildeki **Onayla / Reddet** butonuna tıklar (siteye girmeden) ya da
   panelin **Mazeretler** sekmesinden karar verir.
4. Onay → `mazeretli`, red → `yok` olarak işlenir; üyeye sonuç maili gider.

---

## İsteğe bağlı: takvimi otomatik doldur

Her hafta elle takvim üretmek istemiyorsan:

1. Apps Script'te sol menüden **Tetikleyiciler** (saat simgesi) → **Tetikleyici ekle**.
2. Fonksiyon: `haftalikTakvimiDoldur`, Olay kaynağı: *Zamana dayalı*, *Hafta zamanlayıcı*, Pazar.
3. Kaydet. Her hafta önümüzdeki 8 haftanın çalışmaları otomatik oluşur (var olanlar tekrarlanmaz).

---

## Sorun giderme

| Belirti | Çözüm |
|---|---|
| "Sunucuya ulaşılamadı" | `config.js` içindeki `API_URL` doğru mu? `/exec` ile bitiyor mu? |
| "Sunucudan beklenmeyen yanıt geldi" | Dağıtımda **Erişimi olan: Herkes** seçili mi? |
| Mail gelmiyor | Gmail'de *Spam* klasörüne bak. Apps Script'in günlük limiti 100 mail (fazlasıyla yeter). |
| Kod değişikliği siteye yansımıyor | Apps Script'te **yeni sürüm** olarak yeniden dağıtman gerekir. |
| Admin şifremi unuttum | Apps Script'te `adminSifresiniSifirla` fonksiyonundaki `YENI_SIFRE` değerini değiştirip çalıştır. |
| Üye giriş yapamıyor | Kullanıcı adını Üyeler sekmesindeki "Giriş bilgisi" sütunundan kontrol et. |
| Yeni sütunlar görünmüyor | `guncellemeyiYap` fonksiyonunu çalıştırmayı unutmuş olabilirsin. |
| Üye listesi boş | Henüz üye eklenmemiştir. Yetkili girişinden ekle. |

---

## Güvenlik notları

- Şifreler düz metin saklanmaz; her hesaba özel `salt` ile **SHA-256** özetlenir.
- Oturumlar **HMAC-SHA256** ile imzalı jetonlarla yürür, 12 saat sonra düşer.
- Maildeki onay/red linkleri imzalıdır; tahmin edilemez ve değiştirilemez.
- Veritabanı Sheet'i senin Drive'ında, özel kalır. Kimseyle paylaşma.
- `backend/Code.gs` dosyasını GitHub'a yüklerken `SETUP` içindeki **şifreyi silip**
  `'degistir'` gibi bir yer tutucu bırakman önerilir — depo public olduğu için.

---

## Takım logosu

Luminous logosu pakete dahil ve kullanıma hazır:

- `assets/logo.png` — giriş ekranında ve üst barda görünen logo (beyaz zemini saydam yapıldı)
- `assets/favicon.png` — tarayıcı sekmesindeki kare simge

Logoyu değiştirmek istersen bu iki dosyayı aynı isimle değiştirmen yeterli.
Dosya silinirse site bozulmaz; yedek olarak mavi "L" işareti görünür.

---

## Dosya yapısı

```
luminous-yoklama/
├── index.html          Giriş ekranı (üye ve kaptan)
├── yonetim.html        Admin ve yönetici girişi
├── panel.html          Yetkili paneli (role göre şekil alır)
├── uye.html            Üye paneli
├── assets/
│   ├── config.js       ← API adresi burada (düzenlemen gereken tek dosya)
│   ├── logo.png        Luminous logosu (saydam zeminli)
│   ├── favicon.png     Tarayıcı sekmesi simgesi
│   ├── api.js          API istemcisi, oturum, ortak yardımcılar
│   ├── style.css       Tüm stiller
│   ├── panel.js        Yetkili paneli mantığı
│   └── uye.js          Üye paneli mantığı
├── backend/
│   └── Code.gs         Google Apps Script arka ucu
├── .nojekyll
└── README.md
```
