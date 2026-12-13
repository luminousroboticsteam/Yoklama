# Luminous Yoklama — sürüm 3.4

## Kurulum

### 1) Apps Script
1. `Code.gs`'i editöre yapıştır (önce Ctrl+A, Delete). Üstte **`sürüm 3.4`** yazmalı.
2. **`guncellemeyiYap`** → Çalıştır.
3. **`sezonTakvimiIceAktar`** → Çalıştır. 59 kayıt yazar.
4. **Dağıt → Dağıtımları yönet → kalem → Sürüm: "Yeni sürüm" → Dağıt.**

### 2) GitHub
Şunları depo köküne yükle (**`kayit.html` ve `assets/kayit.js` yeni dosyalar**):
`index.html`, `kayit.html`, `panel.html`, `uye.html`, `yonetim.html`, `assets/`

Sonra sitede **Cmd+Shift+R** / **Ctrl+Shift+R**.

### 3) Üye kaydını aç
Panel → **Ayarlar → Takım ayarları → Üye kaydı** bölümüne bir takım kodu yaz
(örn. `luminous9233`), **"Üye kaydı açık"** kutusunu işaretle, kaydet.
Üyelere sitenin normal adresini ve kodu vermen yeterli — kayıt giriş ekranının içinde.

---

## Yavaşlığın sebebi ve çözümü

Site 2-3 gün önce yavaşladı çünkü takvime **104 çalışma** eklendi ve koddaki
üç yer bu sayıyla kötü ölçekleniyordu:

1. **Katılım hesabı kare karmaşıklıktaydı.** Her üyenin her çalışması için
   yoklama ve mazeret listelerinin tamamı baştan taranıyordu. 104 çalışma × 40 üye
   = sekiz binden fazla tam tarama. Artık `calisma_id|uye_id` dizini bir kez
   kuruluyor, arama tek adımda yapılıyor.
2. **Her hücre ayrı yazılıyordu.** Bir yetkili satırını güncellemek 13 ayrı
   Google API çağrısı demekti. Artık satırın tamamı tek çağrıda yazılıyor,
   üstelik sadece gerçekten değişen alan varsa.
3. **Aynı sekme defalarca okunuyordu.** Tek bir panel isteğinde aynı tablo
   onlarca kez yeniden indiriliyordu. Artık istek başına bir kez okunup
   önbelleğe alınıyor, yazma olunca önbellek düşüyor.

4. **Tarih dönüşümleri pahalıydı.** Her çalışma için ~6 `Utilities.formatDate`
   çağrısı yapılıyordu; 100+ çalışmada panel başına 600'den fazla pahalı çağrı.
   Artık saat dilimi farkı gün başına bir kez hesaplanıp saklanıyor, geri kalanı
   düz aritmetik. Bu değişikliği bir yıllık tarih aralığında eski mantıkla
   karşılaştırarak doğruladım: İstanbul saatinde 8000 karşılaştırmada sıfır fark.
   Saat dilimi yaz saati uygulayan bir yere çevrilirse (örn. Londra) hızlı yol
   kendini kapatıyor, geçiş günlerinde yanlış saat üretmiyor.

Ayrıca toplu üretim ve toplu silme tek çağrıya indirildi — 104 çalışma üretmek
104 ayrı yazma yerine bir yazma. Log sekmesi de son 2000 kayıtla sınırlandı,
sonsuza kadar büyümüyor.

Beklenen fark: panel açılışı dakikalar yerine birkaç saniye.

---

## Yeni: üyeyi kaptan yapma

Kaptanlar da artık herkesle aynı yerden, aynı takım koduyla kaydoluyor —
ayrı bir giriş yolu yok. Kaydolduktan sonra **admin veya yönetici** onu
kaptana çeviriyor.

**Panel → Üyeler** sekmesinde her üyenin satırında **"Kaptan yap"** düğmesi var.
Basınca ne olacağını açıklayan bir onay çıkıyor. Kaptan olanlar aynı listede
"kaptan" rozetiyle görünmeye devam ediyor ve yanlarında **"Üyeliğe al"**
düğmesi oluyor — geri almak istersen.

Dönüşümde satır Üyeler tablosundan Yetkililer tablosuna **taşınıyor**;
kimlik numarası, şifre özeti, salt, kullanıcı adı ve e-posta aynen korunuyor.
Kimlik numarası değişmediği için **geçmiş yoklama ve mazeret kayıtları bağlı
kalıyor** — katılım yüzdesi sıfırlanmıyor, kişi yeni şifre almıyor.

Kaptan olunca kendi katılımını görme ve mazeret bildirme otomatik açılıyor.
Mazeret onaylama ve takvime kayıt ekleme izinleri kapalı başlıyor; istersen
Yetkililer sekmesinden tek tek açarsın.

Birkaç kural: kimse kendi rolünü değiştiremiyor; yalnızca kaptanlar üyeliğe
alınabiliyor (admin ve yönetici rolleri bu düğmeyle değiştirilemiyor);
yönetici atamak hâlâ sadece adminde.

## 3.3'te giderilen hata — üye panelinde "undefined" tarihler

Üye paneli çalışmaların tarih ve saatini `basISO`, `bitISO`, `mazeretSonISO`
alanlarından okuyor, ama `uyePanel` bu üç alanı üyeye gönderdiği listeye
kopyalamıyordu. Tarih yerine "undefined", saat yerine boşluk görünüyordu —
mazeret kartlarında, takvimde, yaklaşanlarda ve katılım geçmişinde.

Daha önce fark edilmemesinin sebebi, mazeret kartlarının zaten hiç
görünmemesiydi (3.2'de düzelen hata). Kartlar görünür olunca eksik alanlar
ortaya çıktı.

Düzelttikten sonra üye panelinin okuduğu bütün alanları arka ucun gönderdiği
alanlarla karşılaştırdım; başka eksik yok. Yönetim panelinde de aynı kontrolü
yaptım, orada da eksik yok.

## 3.2'de giderilen hata — üyeler mazeret bildiremiyordu

Google Sheets, `mazeret_son` hücresine yazılan `2026-12-16 19:30` metnini
otomatik olarak **tarih değerine** çeviriyor. Kod bu hücreyi metin sanıp
okumaya çalışıyor, okuyamayınca mazeret penceresi kapalı sayılıyordu — üyeye
hiçbir uyarı göstermeden. Bunu Date değeriyle test ederek doğruladım: eski kod
"Invalid time value" veriyor, yeni kod `2027-03-15 19:30 · açık` döndürüyor.

İki katmanlı düzeltildi:
1. `calismaDetay` artık hücredeki Date değerini doğru metne çeviriyor.
2. `guncellemeyiYap` tarih/saat sütunlarını düz metin biçimine alıp
   içlerindeki Date değerlerini metne yazıyor, böylece tekrar olmuyor.

## Yeni: üyeler kendi e-postasını ekleyebiliyor

Üye paneli → **Ayarlar** → **E-posta adresin**. Üye istediği zaman e-posta
ekler, değiştirir veya boş bırakıp kaldırır. Yanında ne işe yaradığı yazıyor:
yeni çalışma ve etkinlik bildirimleri, mazeret kararı bildirimi.
Kaptanlar için de çalışıyor. Aynı e-posta başka hesapta varsa reddediliyor.

## Yeni özellikler

### Üye kaydı — giriş ekranının içinde
Giriş ekranında şifre kutusunun altında **"Hesap oluştur"** düğmesi var
(yalnızca kayıt açıkken görünür). Basınca aynı sayfada kayıt formu açılıyor,
"Giriş yap" bağlantısıyla geri dönülüyor. Ayrı sayfaya gitmek gerekmiyor.
`kayit.html` adresi duruyor ama artık giriş ekranına yönlendiriyor.

Üye takım kodunu girer, ad-soyad, kullanıcı adı ve şifresini yazar, hesabı
anında açılır. Artık tek tek üye ekleyip şifre dağıtmana gerek yok.

E-posta alanı isteğe bağlı ve yanında şu not var: takvime yeni bir çalışma veya
yeni bir etkinlik eklendiğinde bildirim maili gideceği, mazeret kararının da
mail ile bildirileceği, e-posta bırakılmazsa bu bildirimlerin alınamayacağı.

Kayıt kapalıyken sayfa "kayıt kapalı" der ve kimse hesap açamaz. Takım kodunu
yalnızca ayarları değiştirebilenler görür — üye paneline hiç gönderilmez.

### Takvim: 59 kayıt, 7 kategori
`luminousroboticsteam.github.io/takvim.html` sayfasındaki takvimin tamamı
aktarıldı; üstüne resmî FIRST takviminden eksik kalan üç kalem eklendi.
Tarihler kaynaktaki gün adlarıyla tek tek doğrulandı, sıfır uyuşmazlık.

| Kategori | Kayıt |
|---|---|
| FRC | 34 |
| Özel gün | 7 |
| Hibe | 6 |
| Görev | 6 |
| Ödül | 4 |
| VEX | 2 |

Kilometre taşı olarak yıldızlananlar: Kickoff, Week Zero, Ankara Regional,
FIRST Championship, VEX Worlds, Impact Award kapanışı.

**9233'ün 2027 sezonundaki tek kayıtlı etkinliği Ankara Regional**
(19–21 Mart 2027, ODTÜ GVO Lisesi Spor Salonu, Çankaya — event kodu TUAK).
frc-events.firstinspires.org/team/9233 sayfasından doğrulandı.

Takvimdeki resmi tatiller (Cumhuriyet Bayramı, Ramazan, 23 Nisan, 1 Mayıs,
Kurban, 19 Mayıs) ayrı kayıt olarak değil, **tatil aralığı** olarak işlendi:
o günler takvimde taralı görünür ve o günlere çalışma üretilmez.

---

## Düzeltmeler

### Kaptan yetkileri
Kaptanın **kendi katılımını görmesi ve kendi mazeretini bildirmesi artık
opsiyon değil** — her kaptanda açık, üyelerle aynı. "Katılım aç/kapat"
düğmesi kaldırıldı.

Kaptanda opsiyonel olan yalnızca iki şey kaldı:
- **Mazeret aç/kapat** — üyelerin mazeretlerini onaylayıp reddedebilme
- **Takvim aç/kapat** — sezon takvimine kayıt ekleyip düzenleyebilme

### Takım ayarları
Artık **admin ve yönetici** görebiliyor (önceden sadece admin).

### Giderilen hata
Yetkililer sekmesindeki "Mazeret aç" düğmesi tanımsız bir değişkene bakıyordu
ve tıklanınca hata veriyordu. Düzeltildi.
