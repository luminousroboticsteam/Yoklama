# Luminous Yoklama — sürüm 2.5 kurulumu

## 1) Apps Script

1. `Code.gs` içeriğini editöre yapıştır (önce Ctrl+A, Delete). Üstte **`sürüm 2.5`** yazmalı.
2. **`guncellemeyiYap`** → Çalıştır. (Tatilleri yazar, tatile denk gelen çalışmaları siler.)
3. **`sezonTakvimiIceAktar`** → Çalıştır. **Bu adım atlanırsa FRC takvimi ve
   Ankara Regional takvimde görünmez.** Eski hatalı kayıtları silip 22 doğru kaydı yazar.
4. **Dağıt → Dağıtımları yönet → kalem → Sürüm: "Yeni sürüm" → Dağıt.**

## 2) GitHub

`index.html`, `panel.html`, `uye.html`, `yonetim.html`, `assets/` → üzerine yaz.

Yükledikten sonra sitede **Ctrl+Shift+R** (Mac: `Cmd+Shift+R`) ile sayfayı zorla yenile.
Normal yenileme tarayıcıdaki eski dosyaları kullanabilir.

## 3) Bu sürümde ne değişti

### Takvime ekleme bölümü yeniden düzenlendi
Takvim sekmesinde artık "Takvime ekle" başlığı altında iki ayrı kart var:

- **Etkinlik · yarışma · hibe · ödül ekle** — takım çalışması dışındaki her şey.
  Kategori seç (FRC, VEX, Hibe, Ödül, Etkinlik), başlık, tarih, saat, açıklama gir.
  Çok günlük kayıtlar için bitiş tarihi de var. Kilometre taşı işaretlersen takvimde
  yıldızla görünür. Bu kart artık listenin en üstünde.
- **Takım çalışması ekle** — yoklaması alınan çalışmalar, eskisi gibi.

**Etkinlik** kategorisini seçtiğinde "Bu etkinliğe yoklama da aç" kutusu çıkıyor.
İşaretlersen kayıt eklenir eklenmez yoklaması da açılır; saati "Saat / not"
alanına yazdığın değerden okunur (ör. `14:00–17:00`), boşsa 16:30–17:30 kabul edilir.

### FRC 2027 takvimi — 22 kayıt
firstinspires.org takviminden alındı, tarihler düzeltildi (önceki sürümde 12 gün kaymıştı):

- **9 Ocak 2027** — FRC 2027 Kickoff (12:00–13:30 ET) ve sanal kit paylaşımı
- 12 Ocak — Digital Animation Award son teslim
- 13 Ocak — Resmî Q&A açılışı · 16 Ocak — kit değişim sistemi kapanışı
- 18 Ocak — FIRST Choice öncelikli listesi kapanışı · 21 Ocak — ek etkinlik ödemeleri
- 29 Ocak — FIRST Choice normal sipariş dönemi
- 4 Şubat — Woodie Flowers & Leadership Award kapanışı
- 11 Şubat — FIRST Impact Award kapanışı
- 20 Şubat — Week Zero
- 3–7 Mart (1. hafta) · 10–14 Mart (2.) · 17–21 Mart (3.) · 24–28 Mart (4.)
  · 31 Mart–4 Nisan (5.) · 7–11 Nisan (6.) · 14–18 Nisan (7.) hafta yarışmaları
- **19–21 Mart 2027 — Ankara Regional**, ODTÜ GVO Lisesi Spor Salonu, Çankaya.
  Event kodu TUAK, 3. hafta. Takvimde kilometre taşı olarak yıldızlı.
- 16 Nisan — Championship ödemesi · 21 Nisan — FIRST Choice ve Q&A kapanışı
- **28 Nisan – 1 Mayıs 2027** — FIRST Championship, Houston

### Tatiller (2.4'ten)
MEB 2026-2027 takvimi ve resmi tatiller: 1 Ocak, 25 Ocak–5 Şubat, 8–12 Mart,
23 Nisan, 15–19 Mayıs, 26 Haziran sonrası. Bu günlerde çalışma üretilmez;
takvimde taralı görünür. **Ayarlar → Takım ayarları → Tatiller**'den düzenlenir.
