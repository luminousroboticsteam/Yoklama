/*************************************************************
 *  LUMINOUS ROBOTİK TAKIMI — YOKLAMA & MAZERET SİSTEMİ
 *  Google Apps Script arka ucu (backend)  —  sürüm 3.4
 *
 *  YETKİ KADEMELERİ
 *   • ADMIN    (mentor)         : Her şeyi yapar. Yetkilileri sadece admin atar.
 *   • YÖNETİCİ (takım kaptanı)  : Yoklama alır, mazeret karara bağlar,
 *                                 üye ekler/siler, çalışma ekler.
 *   • KAPTAN   (bölüm şefi)     : Sadece takvim/program atar.
 *                                 Admin izin verirse kendi katılımını da görür.
 *   • ÜYE                       : Katılımını görür, mazeret bildirir.
 *
 *  GÜNCELLEME NOTU (1.x -> 2.0)
 *   Kodu yapıştırdıktan sonra BİR KEZ "guncellemeyiYap" fonksiyonunu çalıştır.
 *   Mevcut hesaplar, üyeler ve kayıtlar korunur; sadece yeni sütunlar eklenir.
 *************************************************************/

// ====================== 1) KURULUM AYARLARI ======================
var SETUP = {
  TAKIM_ADI:     'Luminous Robotik Takımı',
  ADMIN_AD:      'Doruk',
  ADMIN_SOYAD:   'Gökçe',
  ADMIN_EPOSTA:  'luminousroboticsteam@gmail.com',
  ADMIN_SIFRE:   'degistir',      // yalnızca ilk kurulumda kullanılır
  SAAT_DILIMI:   'Europe/Istanbul',
  MAZERET_PENCERE_SAAT: 2,        // yeni çalışmada mazeret son tarihi için varsayılan
  SITE_ADRESI:   'https://luminousroboticsteam.github.io/Yoklama/'
};

/**
 * Çalışma üretilmeyecek tarih aralıkları (MEB 2026-2027 çalışma takvimi
 * + 2027 resmi tatilleri). Ayarlar sekmesinden düzenlenebilir.
 */
var VARSAYILAN_TATILLER = [
  { bas: '2027-01-01', bit: '2027-01-01', ad: 'Yılbaşı' },
  { bas: '2027-01-25', bit: '2027-02-05', ad: 'Yarıyıl tatili' },
  { bas: '2027-03-08', bit: '2027-03-12', ad: '2. dönem ara tatili (Ramazan Bayramı)' },
  { bas: '2027-04-23', bit: '2027-04-23', ad: 'Ulusal Egemenlik ve Çocuk Bayramı' },
  { bas: '2027-05-01', bit: '2027-05-01', ad: 'Emek ve Dayanışma Günü' },
  { bas: '2027-05-15', bit: '2027-05-19', ad: 'Kurban Bayramı' },
  { bas: '2027-06-26', bit: '2027-09-12', ad: 'Yaz tatili (okul kapalı)' }
];

var VARSAYILAN_PROGRAM = [
  { gun: 1, baslangic: '16:30', bitis: '17:30', baslik: 'Takım Çalışması' },
  { gun: 5, baslangic: '16:30', bitis: '17:30', baslik: 'Takım Çalışması' }
];

// ====================== 2) SABİTLER ======================
var TABS = {
  AYARLAR: 'Ayarlar', YETKILILER: 'Yetkililer', UYELER: 'Uyeler',
  CALISMA: 'Calismalar', SEZON: 'SezonTakvimi',
  YOKLAMA: 'Yoklama', MAZERET: 'Mazeretler', LOG: 'Log'
};

var HEADERS = {
  Ayarlar:    ['anahtar', 'deger'],
  Yetkililer: ['id', 'ad', 'soyad', 'eposta', 'kullanici_adi', 'sifre_hash', 'salt', 'rol', 'aktif', 'uye_takibi', 'olusturma', 'ekleyen', 'etkinlik_yetkisi', 'mazeret_yetkisi'],
  Uyeler:     ['id', 'ad', 'soyad', 'eposta', 'kullanici_adi', 'sifre_hash', 'salt', 'aktif', 'olusturma', 'ekleyen'],
  Calismalar: ['id', 'tarih', 'baslangic', 'bitis', 'baslik', 'aciklama', 'mazeret_son', 'olusturma', 'olusturan'],
  SezonTakvimi:['id', 'baslik', 'kategori', 'baslangic', 'bitis', 'saat', 'aciklama', 'kilometre', 'olusturma', 'olusturan'],
  Yoklama:    ['id', 'calisma_id', 'uye_id', 'durum', 'isaretleyen', 'guncelleme'],
  Mazeretler: ['id', 'calisma_id', 'uye_id', 'gerekce', 'gonderim', 'durum', 'karar_zamani', 'karar_veren'],
  Log:        ['zaman', 'aktor', 'islem', 'detay']
};

var ROL = { ADMIN: 'admin', YONETICI: 'yonetici', KAPTAN: 'kaptan', UYE: 'uye' };
var ROL_ADI = { admin: 'Admin', yonetici: 'Yönetici', kaptan: 'Kaptan', uye: 'Üye' };
var YETKILI_ROLLER = [ROL.ADMIN, ROL.YONETICI, ROL.KAPTAN];

/**
 * Sezon takvimi kategorileri — her biri ayrı bir takvim gibi davranır.
 * yoklama:true olan kategoride kayıt çalışmaya çevrilip yoklama açılabilir.
 */
var KATEGORI = {
  frc:      { ad: 'FRC',      yoklama: false },
  vex:      { ad: 'VEX',      yoklama: false },
  hibe:     { ad: 'Hibe',     yoklama: false },
  odul:     { ad: 'Ödül',     yoklama: false },
  etkinlik: { ad: 'Etkinlik', yoklama: true  },
  gorev:    { ad: 'Görev',    yoklama: true  },
  ozel:     { ad: 'Özel gün', yoklama: false }
};
function kategoriAdi(k) { return (KATEGORI[k] || {}).ad || 'Etkinlik'; }
function kategoriVar(k) { return !!KATEGORI[k]; }

var DURUM = { VAR: 'var', YOK: 'yok', MAZERETLI: 'mazeretli', BOS: 'bos' };
var MAZERET_DURUM = { BEKLIYOR: 'bekliyor', ONAYLANDI: 'onaylandi', REDDEDILDI: 'reddedildi' };
var TOKEN_OMRU_SAAT = 12;

// ====================== 3) KURULUM & GÜNCELLEME ======================
function kurulumuYap() {
  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty('SPREADSHEET_ID'), ss = null;
  if (ssId) { try { ss = SpreadsheetApp.openById(ssId); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create(SETUP.TAKIM_ADI + ' — Yoklama Veritabanı');
    props.setProperty('SPREADSHEET_ID', ss.getId());
  }
  ss.setSpreadsheetTimeZone(SETUP.SAAT_DILIMI);
  basliklariYaz(ss);
  ['Sheet1', 'Sayfa1'].forEach(function (n) {
    var s = ss.getSheetByName(n);
    if (s && ss.getSheets().length > 1) ss.deleteSheet(s);
  });
  if (!props.getProperty('TOKEN_SECRET')) {
    props.setProperty('TOKEN_SECRET', Utilities.getUuid() + Utilities.getUuid());
  }

  ayarYaz('takim_adi', SETUP.TAKIM_ADI);
  ayarYaz('saat_dilimi', SETUP.SAAT_DILIMI);
  if (!ayarOku('mazeret_pencere_saat')) ayarYaz('mazeret_pencere_saat', String(SETUP.MAZERET_PENCERE_SAAT));
  ayarYaz('site_adresi', SETUP.SITE_ADRESI);
  if (!ayarOku('program')) ayarYaz('program', JSON.stringify(VARSAYILAN_PROGRAM));
  if (!ayarOku('tatiller')) ayarYaz('tatiller', JSON.stringify(VARSAYILAN_TATILLER));
  if (!ayarOku('kayit_acik')) ayarYaz('kayit_acik', 'false');
  if (!ayarOku('kayit_kodu')) ayarYaz('kayit_kodu', '');

  if (!satirlar(TABS.YETKILILER).filter(function (y) { return String(y.rol) === ROL.ADMIN; }).length) {
    var salt = Utilities.getUuid();
    ekle(TABS.YETKILILER, {
      id: yeniId('a'), ad: SETUP.ADMIN_AD, soyad: SETUP.ADMIN_SOYAD,
      eposta: String(SETUP.ADMIN_EPOSTA).trim().toLowerCase(),
      kullanici_adi: kullaniciAdiUret(SETUP.ADMIN_AD, SETUP.ADMIN_SOYAD, SETUP.ADMIN_EPOSTA),
      sifre_hash: sifreHash(SETUP.ADMIN_SIFRE, salt), salt: salt,
      rol: ROL.ADMIN, aktif: 'true', uye_takibi: 'false',
      olusturma: zamanMetin(simdi()), ekleyen: 'kurulum'
    });
  }
  log('sistem', 'kurulum', 'Kurulum tamamlandı');
  return 'KURULUM TAMAM!\n\nVeritabanı: ' + ss.getUrl();
}

function basliklariYaz(ss) {
  Object.keys(TABS).forEach(function (k) {
    var ad = TABS[k];
    var sh = ss.getSheetByName(ad) || ss.insertSheet(ad);
    var h = HEADERS[ad];
    if (sh.getMaxColumns() < h.length) sh.insertColumnsAfter(sh.getMaxColumns(), h.length - sh.getMaxColumns());
    sh.getRange(1, 1, 1, h.length).setValues([h])
      .setFontWeight('bold').setBackground('#0f172a').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  });
}

/**
 * 1.x tablolarında yeni sütunlar ortaya eklendiği için mevcut veriler
 * bir sütun sola kaymış olur. Bu fonksiyon boş sütun açarak verileri
 * doğru yere kaydırır. Veri SİLMEZ, sadece hizalar.
 */
function sutunlariDuzelt() {
  var ss = ss_(), rapor = [];

  /** Sekmedeki ilk 60 satırın belirtilen sütununu dizi olarak verir. */
  function sutun(sh, no) {
    var son = Math.min(sh.getLastRow(), 61);
    if (son < 2 || no > sh.getMaxColumns()) return [];
    return sh.getRange(2, no, son - 1, 1).getValues().map(function (r) { return r[0]; });
  }
  function dolu(x) { return x !== '' && x !== null && x !== undefined; }
  function hashGibi(x) { return /^[0-9a-f]{64}$/i.test(String(x)); }
  function tarihGibi(x) {
    if (Object.prototype.toString.call(x) === '[object Date]') return true;
    return /^\d{4}-\d{2}-\d{2}/.test(String(x));
  }
  function herhangi(dizi, test) {
    for (var i = 0; i < dizi.length; i++) { if (dolu(dizi[i]) && test(dizi[i])) return true; }
    return false;
  }

  // --- Uyeler: kullanici_adi 5. sütun. Orada şifre özeti varsa veri kaymış. ---
  var u = ss.getSheetByName(TABS.UYELER);
  if (u && u.getLastRow() > 1 && herhangi(sutun(u, 5), hashGibi)) {
    u.insertColumnBefore(5);
    rapor.push('Uyeler: kullanici_adi sütunu açıldı, veriler kaydırıldı');
  }

  // --- Yetkililer: kullanici_adi 5., uye_takibi 10. sütun ---
  var y = ss.getSheetByName(TABS.YETKILILER);
  if (y && y.getLastRow() > 1) {
    if (herhangi(sutun(y, 5), hashGibi)) {
      y.insertColumnBefore(5);
      rapor.push('Yetkililer: kullanici_adi sütunu açıldı');
    }
    // uye_takibi yalnızca true/false olabilir; tarih görüyorsak orası aslında olusturma
    if (herhangi(sutun(y, 10), tarihGibi)) {
      y.insertColumnBefore(10);
      rapor.push('Yetkililer: uye_takibi sütunu açıldı');
    }
  }

  // --- Calismalar: mazeret_son 7. sütun. 8. sütun boşsa veri kaymış. ---
  var c = ss.getSheetByName(TABS.CALISMA);
  if (c && c.getLastRow() > 1) {
    var c7 = sutun(c, 7), c8 = sutun(c, 8);
    var c8Bos = true;
    for (var i = 0; i < c8.length; i++) { if (dolu(c8[i])) { c8Bos = false; break; } }
    if (c8Bos && herhangi(c7, tarihGibi)) {
      c.insertColumnBefore(7);
      rapor.push('Calismalar: mazeret_son sütunu açıldı');
    }
  }

  basliklariYaz(ss);
  if (!rapor.length) rapor.push('Sütun yapısı zaten doğruydu, kaydırma gerekmedi');
  return rapor;
}

/**
 * 1.x -> 2.x geçişi. Veri SİLMEZ: eksik sütunları açar, verileri hizalar,
 * sonra yeni alanları doldurur. Birden fazla kez çalıştırmak zararsızdır.
 */
function guncellemeyiYap() {
  var ss = ss_();
  basliklariYaz(ss);
  var rapor = sutunlariDuzelt();

  // Yetkililer: kullanici_adi + uye_takibi
  var kullanilan = {};
  satirlar(TABS.YETKILILER).forEach(function (y) {
    if (String(y.kullanici_adi)) kullanilan[String(y.kullanici_adi).toLowerCase()] = true;
  });
  satirlar(TABS.UYELER).forEach(function (u) {
    if (String(u.kullanici_adi)) kullanilan[String(u.kullanici_adi).toLowerCase()] = true;
  });

  var sayac = 0;
  satirlar(TABS.YETKILILER).forEach(function (y) {
    var d = {};
    if (!String(y.kullanici_adi)) {
      d.kullanici_adi = benzersizKullaniciAdi(kullaniciAdiUret(y.ad, y.soyad, y.eposta), kullanilan);
      kullanilan[d.kullanici_adi.toLowerCase()] = true;
    }
    if (String(y.rol) === ROL.KAPTAN && String(y.uye_takibi) !== 'true') d.uye_takibi = 'true';
    if (String(y.etkinlik_yetkisi) === '') d.etkinlik_yetkisi = 'false';
    if (String(y.mazeret_yetkisi) === '') d.mazeret_yetkisi = 'false';
    if (String(y.aktif) === '') d.aktif = 'true';
    if (Object.keys(d).length) { guncelle(TABS.YETKILILER, y._satir, d); sayac++; }
  });
  rapor.push(sayac + ' yetkili güncellendi');

  sayac = 0;
  satirlar(TABS.UYELER).forEach(function (u) {
    var d = {};
    if (!String(u.kullanici_adi)) {
      d.kullanici_adi = benzersizKullaniciAdi(kullaniciAdiUret(u.ad, u.soyad, u.eposta), kullanilan);
      kullanilan[d.kullanici_adi.toLowerCase()] = true;
    }
    if (String(u.aktif) === '') d.aktif = 'true';
    if (Object.keys(d).length) { guncelle(TABS.UYELER, u._satir, d); sayac++; }
  });
  rapor.push(sayac + ' üye güncellendi (kullanıcı adı atandı)');

  // Çalışmalar: mazeret_son
  var pencere = Number(ayarOku('mazeret_pencere_saat') || SETUP.MAZERET_PENCERE_SAAT);
  sayac = 0;
  satirlar(TABS.CALISMA).forEach(function (c) {
    if (String(c.mazeret_son)) return;
    var son = new Date(birlestir(c.tarih, c.bitis).getTime() + pencere * 3600000);
    guncelle(TABS.CALISMA, c._satir, { mazeret_son: zamanMetin(son) });
    sayac++;
  });
  rapor.push(sayac + ' çalışmaya mazeret son tarihi eklendi');

  // Sheets'in tarihe çevirdiği hücreleri metne geri al (mazeret penceresi bozuluyordu)
  var mt = tarihSutunlariniMetneCevir();
  rapor.push(mt + ' tarih/saat hücresi metne çevrildi (mazeret penceresi düzeltildi)');

  // Log sekmesi sınırsız büyümesin: son 2000 kayıt kalsın
  var logSh = sheet_(TABS.LOG), logSon = logSh.getLastRow();
  if (logSon > 2001) {
    logSh.deleteRows(2, logSon - 2001);
    onbellegiDusur(TABS.LOG);
    rapor.push((logSon - 2001) + ' eski log satırı temizlendi');
  }

  // Tatil listesi (MEB takvimi) — yoksa varsayılanı yaz
  if (!ayarOku('tatiller')) {
    ayarYaz('tatiller', JSON.stringify(VARSAYILAN_TATILLER));
    rapor.push(VARSAYILAN_TATILLER.length + ' tatil aralığı eklendi (MEB 2026-2027 + resmi tatiller)');
  } else {
    rapor.push('Tatil listesi zaten tanımlı, değiştirilmedi');
  }

  // Tatile denk gelen ileri tarihli çalışmaları temizle
  var tz2 = tatildekiCalismalariTemizle();
  rapor.push(tz2.silinen + ' çalışma tatile denk geldiği için silindi' +
    (tz2.korunan ? ' (' + tz2.korunan + ' tanesi yoklama/mazeret kaydı olduğu için korundu)' : ''));

  // Haftalık program: ileriye dönük çalışma yoksa 1 yıllık üret
  var bugunStr = Utilities.formatDate(simdi(), SETUP.SAAT_DILIMI, 'yyyy-MM-dd');
  var ileride = satirlar(TABS.CALISMA).filter(function (c) {
    return gunduzTarih(c.tarih) > bugunStr;
  }).length;
  if (!ileride) {
    var bitisD = new Date(simdi().getTime() + 364 * 86400000);
    var uretilen = programUret(bugunStr, Utilities.formatDate(bitisD, SETUP.SAAT_DILIMI, 'yyyy-MM-dd'),
      'Haftalık program');
    rapor.push(uretilen + ' haftalık çalışma takvime eklendi (Pazartesi + Cuma 16:30–17:30, 1 yıl)');
  } else {
    rapor.push('Takvimde zaten ' + ileride + ' ileri tarihli çalışma var, yenisi üretilmedi');
  }

  ayarYaz('site_adresi', SETUP.SITE_ADRESI);
  ayarYaz('saat_dilimi', SETUP.SAAT_DILIMI);
  ss.setSpreadsheetTimeZone(SETUP.SAAT_DILIMI);

  var m = 'GÜNCELLEME TAMAM!\n\n' + rapor.join('\n') +
    '\n\nHiçbir hesap veya kayıt silinmedi.' +
    '\nKullanıcı adlarını Üyeler sekmesinden görebilirsin.' +
    '\n\nSıradaki adım: Dağıt > Dağıtımları yönet > kalem > Sürüm: Yeni sürüm > Dağıt';
  Logger.log(m);
  return m;
}

function adminSifresiniSifirla() {
  var YENI_SIFRE = 'YeniSifreyiBuraya';
  var admin = satirlar(TABS.YETKILILER).filter(function (y) { return String(y.rol) === ROL.ADMIN; })[0];
  if (!admin) throw new Error('Admin hesabı yok.');
  if (YENI_SIFRE.length < 6) throw new Error('Şifre en az 6 karakter olmalı.');
  var salt = Utilities.getUuid();
  guncelle(TABS.YETKILILER, admin._satir, { salt: salt, sifre_hash: sifreHash(YENI_SIFRE, salt) });
  return 'Admin şifresi güncellendi: ' + admin.eposta;
}

// ====================== 4) YARDIMCILAR ======================
var _ss = null, _shCache = {}, _satirCache = {};
function ss_() {
  if (_ss) return _ss;
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Kurulum yapılmamış. Önce kurulumuYap() çalıştır.');
  _ss = SpreadsheetApp.openById(id);
  return _ss;
}
/** Yazma sonrası ilgili sekmenin okuma önbelleğini düşürür. */
function onbellegiDusur(ad) {
  if (ad) delete _satirCache[ad]; else _satirCache = {};
}
function sheet_(ad) {
  if (_shCache[ad]) return _shCache[ad];
  var sh = ss_().getSheetByName(ad);
  if (!sh) throw new Error('Sekme yok: ' + ad + '. guncellemeyiYap() çalıştır.');
  _shCache[ad] = sh;
  return sh;
}
function satirlar(ad) {
  if (_satirCache[ad]) return _satirCache[ad];
  var sh = sheet_(ad), son = sh.getLastRow(), h = HEADERS[ad];
  if (son < 2) { _satirCache[ad] = []; return []; }
  var genislik = Math.min(h.length, sh.getMaxColumns());
  var veri = sh.getRange(2, 1, son - 1, genislik).getValues();
  _satirCache[ad] = veri.map(function (r, i) {
    var o = { _satir: i + 2 };
    h.forEach(function (k, j) { o[k] = j < genislik ? r[j] : ''; });
    return o;
  }).filter(function (o) { return String(o[h[0]]).length > 0; });
  return _satirCache[ad];
}
function ekle(ad, obj) { ekleCoklu(ad, [obj]); return obj; }

/** Birden çok satırı TEK yazma çağrısıyla ekler. Toplu üretim için şart. */
/** Sheets'in tarihe/saate çevirmemesi gereken sütunlar. */
var METIN_SUTUN = ['tarih', 'baslangic', 'bitis', 'saat', 'mazeret_son',
                   'olusturma', 'gonderim', 'karar_zamani', 'zaman'];

/**
 * Bu sütunları düz metin biçimine alır ve hücrede Date duranları
 * 'yyyy-MM-dd HH:mm' metnine çevirir. Sheets'in otomatik tarih dönüşümü
 * yüzünden mazeret penceresi okunamaz hâle geliyordu.
 */
function tarihSutunlariniMetneCevir() {
  var duzeltilen = 0;
  Object.keys(HEADERS).forEach(function (tab) {
    var h = HEADERS[tab], sh;
    try { sh = sheet_(tab); } catch (e) { return; }
    var son = sh.getLastRow();
    h.forEach(function (k, j) {
      if (METIN_SUTUN.indexOf(k) < 0) return;
      var kolon = sh.getRange(1, j + 1, Math.max(son, 1), 1);
      kolon.setNumberFormat('@');
      if (son < 2) return;
      var aralik = sh.getRange(2, j + 1, son - 1, 1), v = aralik.getValues(), degisti = false;
      for (var i = 0; i < v.length; i++) {
        if (Object.prototype.toString.call(v[i][0]) === '[object Date]') {
          var d = v[i][0];
          v[i][0] = (k === 'baslangic' || k === 'bitis' || k === 'saat')
            ? saatMetin(d)
            : (k === 'tarih' ? tarihMetin(d) : zamanMetin(d));
          degisti = true; duzeltilen++;
        }
      }
      if (degisti) aralik.setValues(v);
    });
    onbellegiDusur(tab);
  });
  return duzeltilen;
}

function ekleCoklu(ad, nesneler) {
  if (!nesneler || !nesneler.length) return 0;
  var sh = sheet_(ad), h = HEADERS[ad];
  var veri = nesneler.map(function (o) {
    return h.map(function (k) { return o[k] !== undefined ? o[k] : ''; });
  });
  sh.getRange(sh.getLastRow() + 1, 1, veri.length, h.length).setValues(veri);
  onbellegiDusur(ad);
  return veri.length;
}
function guncelle(ad, satir, obj) {
  var sh = sheet_(ad), h = HEADERS[ad];
  var aralik = sh.getRange(satir, 1, 1, h.length);
  var mevcut = aralik.getValues()[0];
  var degisti = false;
  h.forEach(function (k, j) {
    if (obj[k] !== undefined && mevcut[j] !== obj[k]) { mevcut[j] = obj[k]; degisti = true; }
  });
  if (degisti) { aralik.setValues([mevcut]); onbellegiDusur(ad); }
}
function sil(ad, satir) { sheet_(ad).deleteRow(satir); onbellegiDusur(ad); }

/** Birden çok satırı siler. Sondan başa gider ki satır numaraları kaymasın. */
function silCoklu(ad, satirlarDizi) {
  if (!satirlarDizi || !satirlarDizi.length) return 0;
  var sh = sheet_(ad);
  satirlarDizi.slice().sort(function (a, b) { return b - a; })
    .forEach(function (r) { sh.deleteRow(r); });
  onbellegiDusur(ad);
  return satirlarDizi.length;
}

function ayarOku(a) {
  var r = satirlar(TABS.AYARLAR).filter(function (x) { return x.anahtar === a; })[0];
  return r ? String(r.deger) : '';
}
function ayarYaz(a, d) {
  var m = satirlar(TABS.AYARLAR).filter(function (x) { return x.anahtar === a; })[0];
  if (m) guncelle(TABS.AYARLAR, m._satir, { deger: d }); else ekle(TABS.AYARLAR, { anahtar: a, deger: d });
}

function yeniId(o) { return o + '_' + new Date().getTime().toString(36) + Math.random().toString(36).slice(2, 7); }
function sifreHash(s, salt) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '::' + s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
var _tz = null, _ofset = {};
function tz() {
  if (_tz === null) _tz = ayarOku('saat_dilimi') || SETUP.SAAT_DILIMI;
  return _tz;
}
function iki(n) { return n < 10 ? '0' + n : '' + n; }
/**
 * Verilen günde takım saat diliminin UTC farkı (dakika). Gün başına bir kez
 * hesaplanır. Eskiden her tarih dönüşümü ayrı bir Utilities.formatDate
 * çağrısıydı; 100+ çalışmada bu yüzlerce pahalı çağrı demekti.
 */
function ofsetDk(gun) {
  if (_ofset[gun] !== undefined) return _ofset[gun];
  var z = Utilities.formatDate(new Date(gun + 'T12:00:00Z'), tz(), 'Z'); // örn +0300
  var isaret = z.charAt(0) === '-' ? -1 : 1;
  _ofset[gun] = isaret * (Number(z.substr(1, 2)) * 60 + Number(z.substr(3, 2)));
  return _ofset[gun];
}
/**
 * Takım saat diliminde yaz saati uygulaması var mı? Varsa hızlı yol kapanır,
 * geçiş günlerinde yanlış saat üretmemek için Utilities.formatDate kullanılır.
 * İstanbul 2016'dan beri sabit UTC+3 olduğu için hızlı yol açık kalır.
 */
var _yazSaati = null;
function yazSaatiVar() {
  if (_yazSaati === null) {
    var y = new Date().getUTCFullYear();
    _yazSaati = ofsetDk(y + '-01-15') !== ofsetDk(y + '-07-15');
  }
  return _yazSaati;
}
/** Date'i takım saatine kaydırır; sonrasında UTC okuyucuları yerel saati verir. */
function yerel_(d) {
  var g = d.getUTCFullYear() + '-' + iki(d.getUTCMonth() + 1) + '-' + iki(d.getUTCDate());
  return new Date(d.getTime() + ofsetDk(g) * 60000);
}
function simdi() { return new Date(); }
function zamanMetin(d) {
  if (yazSaatiVar()) return Utilities.formatDate(d, tz(), 'yyyy-MM-dd HH:mm');
  var l = yerel_(d);
  return l.getUTCFullYear() + '-' + iki(l.getUTCMonth() + 1) + '-' + iki(l.getUTCDate()) +
         ' ' + iki(l.getUTCHours()) + ':' + iki(l.getUTCMinutes());
}
function tarihMetin(d) {
  if (yazSaatiVar()) return Utilities.formatDate(d, tz(), 'yyyy-MM-dd');
  var l = yerel_(d);
  return l.getUTCFullYear() + '-' + iki(l.getUTCMonth() + 1) + '-' + iki(l.getUTCDate());
}
function gunduzTarih(v) { return Object.prototype.toString.call(v) === '[object Date]' ? tarihMetin(v) : String(v).slice(0, 10); }
function saatMetin(v) {
  if (Object.prototype.toString.call(v) !== '[object Date]') return String(v).slice(0, 5);
  if (yazSaatiVar()) return Utilities.formatDate(v, tz(), 'HH:mm');
  var l = yerel_(v);
  return iki(l.getUTCHours()) + ':' + iki(l.getUTCMinutes());
}
function birlestir(tarih, saat) {
  var t = gunduzTarih(tarih), s = saatMetin(saat) || '00:00';
  if (yazSaatiVar()) {
    return new Date(Utilities.formatDate(new Date(t + 'T12:00:00Z'), tz(), 'yyyy/MM/dd') + ' ' + s + ':00');
  }
  var y = Number(t.slice(0, 4)), ay = Number(t.slice(5, 7)), g = Number(t.slice(8, 10));
  var sa = Number(s.slice(0, 2)) || 0, dk = Number(s.slice(3, 5)) || 0;
  return new Date(Date.UTC(y, ay - 1, g, sa, dk) - ofsetDk(t) * 60000);
}
/** 'yyyy-MM-dd HH:mm' -> Date */
function metinZaman(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return v;
  var m = String(v).trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(m)) {          // beklenmedik biçim: Date'e bırak
    var d = new Date(m);
    if (!isNaN(d.getTime())) return d;
    throw new Error('Tarih okunamadı: ' + m);
  }
  var p = m.split(/[ T]/);
  return birlestir(p[0], p[1] || '00:00');
}
/** Date -> mutlak ISO 8601 (UTC). Tarayıcı kendi saat dilimine çevirir. */
function isoUTC(d) {
  return d.getUTCFullYear() + '-' + iki(d.getUTCMonth() + 1) + '-' + iki(d.getUTCDate()) +
         'T' + iki(d.getUTCHours()) + ':' + iki(d.getUTCMinutes()) + ':' + iki(d.getUTCSeconds()) + 'Z';
}

function log(a, i, d) {
  try { ekle(TABS.LOG, { zaman: zamanMetin(simdi()), aktor: a, islem: i, detay: d }); } catch (e) {}
}
function kacir(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Türkçe karakterleri sadeleştirerek kullanıcı adı üretir. */
function kullaniciAdiUret(ad, soyad, eposta) {
  var e = String(eposta || '').trim();
  if (e.indexOf('@') > 0) return e.split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '');
  var harita = { 'ı': 'i', 'İ': 'i', 'ğ': 'g', 'Ğ': 'g', 'ü': 'u', 'Ü': 'u', 'ş': 's', 'Ş': 's', 'ö': 'o', 'Ö': 'o', 'ç': 'c', 'Ç': 'c' };
  var s = (String(ad || '') + '.' + String(soyad || '')).replace(/[ıİğĞüÜşŞöÖçÇ]/g, function (c) { return harita[c]; });
  return s.toLowerCase().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '') || 'kullanici';
}
function benzersizKullaniciAdi(taban, kullanilan) {
  var t = taban || 'kullanici', n = t, i = 2;
  while (kullanilan[n.toLowerCase()]) { n = t + i; i++; }
  return n;
}
function tumKullaniciAdlari(haricId) {
  var k = {};
  satirlar(TABS.YETKILILER).forEach(function (y) {
    if (String(y.id) !== String(haricId) && String(y.kullanici_adi)) k[String(y.kullanici_adi).toLowerCase()] = true;
  });
  satirlar(TABS.UYELER).forEach(function (u) {
    if (String(u.id) !== String(haricId) && String(u.kullanici_adi)) k[String(u.kullanici_adi).toLowerCase()] = true;
  });
  return k;
}

// ====================== 5) TOKEN & YETKİ ======================
function imzala(v) {
  return Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(v, PropertiesService.getScriptProperties().getProperty('TOKEN_SECRET'))
  ).replace(/=+$/, '');
}
function tokenUret(p) {
  p.exp = new Date().getTime() + TOKEN_OMRU_SAAT * 3600 * 1000;
  var g = Utilities.base64EncodeWebSafe(JSON.stringify(p)).replace(/=+$/, '');
  return g + '.' + imzala(g);
}
function tokenDogrula(t) {
  if (!t) throw new Error('Oturum bulunamadı. Lütfen tekrar giriş yap.');
  var p = String(t).split('.');
  if (p.length !== 2 || imzala(p[0]) !== p[1]) throw new Error('Geçersiz oturum.');
  var y = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p[0])).getDataAsString());
  if (y.exp < new Date().getTime()) throw new Error('Oturum süresi doldu. Tekrar giriş yap.');
  return y;
}
/** Token sahibinin güncel kaydını getirir (rol değişmişse yakalar). */
function kimlik(token) {
  var p = tokenDogrula(token);
  if (p.rol === ROL.UYE) {
    var u = satirlar(TABS.UYELER).filter(function (x) { return String(x.id) === String(p.id); })[0];
    if (!u) throw new Error('Üye kaydın bulunamadı.');
    if (String(u.aktif) === 'false') throw new Error('Hesabın pasif durumda.');
    return { rol: ROL.UYE, id: String(u.id), ad: u.ad + ' ' + u.soyad, kayit: u, tablo: TABS.UYELER };
  }
  var y = satirlar(TABS.YETKILILER).filter(function (x) { return String(x.id) === String(p.id); })[0];
  if (!y) throw new Error('Yetkili kaydın bulunamadı.');
  if (String(y.aktif) === 'false') throw new Error('Hesabın pasif durumda.');
  if (String(y.rol) !== p.rol) throw new Error('Yetkin değişti, lütfen tekrar giriş yap.');
  return { rol: String(y.rol), id: String(y.id), ad: y.ad + ' ' + y.soyad, kayit: y, tablo: TABS.YETKILILER };
}
function yetkiler(rol, kayit) {
  var admin = rol === ROL.ADMIN, yonetici = rol === ROL.YONETICI, kaptan = rol === ROL.KAPTAN;
  return {
    yetkiliAtayabilir: admin,
    // Üyeyi kaptan yapmak admin ve yöneticide; yönetici atamak yalnızca adminde
    kaptanAtayabilir: admin || yonetici,
    ayarDegistirebilir: admin || yonetici,
    uyeYonetebilir: admin || yonetici,
    yoklamaAlabilir: admin || yonetici,
    // Kaptanda iki şey opsiyonel: mazeret onayı ve takvime kayıt ekleme.
    mazeretKararVerebilir: admin || yonetici || (kaptan && String(kayit && kayit.mazeret_yetkisi) === 'true'),
    takvimYonetebilir: admin || yonetici || kaptan,
    etkinlikYonetebilir: admin || yonetici || (kaptan && String(kayit && kayit.etkinlik_yetkisi) === 'true'),
    // Kendi katılımı ve kendi mazereti kaptanda opsiyonel değil — üyelerle aynı.
    kendiKatilimi: rol === ROL.UYE || kaptan
  };
}
function adminGerek(t) {
  var k = kimlik(t);
  if (k.rol !== ROL.ADMIN) throw new Error('Bu işlemi sadece admin yapabilir.');
  return k;
}
function yoklamaGerek(t) {
  var k = kimlik(t);
  if (!yetkiler(k.rol, k.kayit).yoklamaAlabilir) throw new Error('Bu işlem için yetkin yok.');
  return k;
}
function takvimGerek(t) {
  var k = kimlik(t);
  if (!yetkiler(k.rol, k.kayit).takvimYonetebilir) throw new Error('Bu işlem için yetkin yok.');
  return k;
}
function etkinlikGerek(t) {
  var k = kimlik(t);
  if (!yetkiler(k.rol, k.kayit).etkinlikYonetebilir) {
    throw new Error('Etkinlik yönetme yetkin yok. Admin, hesabına bu izni verebilir.');
  }
  return k;
}
function kaptanAtamaGerek(t) {
  var k = kimlik(t);
  if (!yetkiler(k.rol, k.kayit).kaptanAtayabilir) throw new Error('Kaptan atama yetkin yok.');
  return k;
}
function mazeretGerek(t) {
  var k = kimlik(t);
  if (!yetkiler(k.rol, k.kayit).mazeretKararVerebilir) throw new Error('Mazeret onaylama yetkin yok.');
  return k;
}
function katilimciGerek(t) {
  var k = kimlik(t);
  if (!yetkiler(k.rol, k.kayit).kendiKatilimi) throw new Error('Bu hesapta katılım takibi açık değil.');
  return k;
}
function kararTokeni(id, k) { return imzala('karar|' + id + '|' + k); }

// ====================== 6) HTTP ======================
function doPost(e) {
  var c;
  try {
    var i = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    c = { ok: true, veri: yonlendir(i.action, i) };
  } catch (err) { c = { ok: false, hata: err.message || String(err) }; }
  return ContentService.createTextOutput(JSON.stringify(c)).setMimeType(ContentService.MimeType.JSON);
}
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'karar') return kararSayfasi(p);
  if (p.action === 'ping') {
    return ContentService.createTextOutput(JSON.stringify({ ok: true, veri: { takim: ayarOku('takim_adi'), surum: '3.4' } }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return HtmlService.createHtmlOutput(
    '<div style="font-family:system-ui;padding:40px;max-width:560px;margin:auto">' +
    '<h2>' + kacir(ayarOku('takim_adi') || 'Yoklama Sistemi') + '</h2>' +
    '<p>Bu adres sitenin arka ucudur.</p>' +
    (ayarOku('site_adresi') ? '<p><a href="' + kacir(ayarOku('site_adresi')) + '">Siteye git &rarr;</a></p>' : '') + '</div>');
}

function yonlendir(action, d) {
  switch (action) {
    case 'giris':                 return girisYap(d);
    case 'uye.kaptanYap':         return kaptanYap(d);
    case 'uye.uyeYap':            return uyeYap(d);
    case 'hesap.eposta':          return kendiEpostaGuncelle(d);
    case 'kayit.durum':           return kayitDurumu();
    case 'kayit.ol':              return kendiKaydol(d);
    case 'oturum':                return oturumBilgisi(d);

    case 'yetkili.panel':         return yetkiliPanel(d);
    case 'yetkili.uyeEkle':       return uyeEkle(d);
    case 'yetkili.uyeGuncelle':   return uyeGuncelle(d);
    case 'yetkili.uyeSil':        return uyeSil(d);
    case 'yetkili.isaretle':      return isaretle(d);
    case 'yetkili.topluIsaretle': return topluIsaretle(d);
    case 'yetkili.mazeretKarar':  return mazeretKarar(d);
    case 'yetkili.sifreDegistir': return kendiSifreDegistir(d);

    case 'takvim.calismaEkle':    return calismaEkle(d);
    case 'takvim.calismaGuncelle':return calismaGuncelle(d);
    case 'takvim.calismaSil':     return calismaSil(d);
    case 'takvim.programUret':    return programdanUret(d);
    case 'sezon.ekle':            return sezonEkle(d);
    case 'sezon.guncelle':        return sezonGuncelle(d);
    case 'sezon.sil':             return sezonSil(d);
    case 'sezon.yoklamaAc':       return sezonYoklamaAc(d);

    case 'admin.yetkiliEkle':     return yetkiliEkle(d);
    case 'admin.yetkiliGuncelle': return yetkiliGuncelle(d);
    case 'admin.yetkiliSil':      return yetkiliSil(d);
    case 'admin.ayarKaydet':      return ayarKaydet(d);

    case 'uye.panel':             return uyePanel(d);
    case 'uye.mazeretBildir':     return mazeretBildir(d);
    case 'uye.mazeretGeriCek':    return mazeretGeriCek(d);
    case 'uye.sifreDegistir':     return uyeSifreDegistir(d);
    default: throw new Error('Bilinmeyen işlem: ' + action);
  }
}

// ====================== 7) GİRİŞ ======================
/** Tek giriş noktası: e-posta VEYA kullanıcı adı + şifre. */
/**
 * Kullanıcı kendi e-postasını ekler, değiştirir veya siler.
 * Hem üyeler hem yetkililer için çalışır; hangi tabloda olduğunu kimlik() söyler.
 */
function kendiEpostaGuncelle(d) {
  var k = kimlik(d.token);
  var eposta = String(d.eposta || '').trim().toLowerCase();
  if (eposta && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(eposta)) throw new Error('Geçerli bir e-posta gir.');

  if (eposta) {
    var cakisma = satirlar(TABS.UYELER).filter(function (u) {
      return String(u.eposta).toLowerCase() === eposta && String(u.id) !== k.id;
    })[0] || satirlar(TABS.YETKILILER).filter(function (y) {
      return String(y.eposta).toLowerCase() === eposta && String(y.id) !== k.id;
    })[0];
    if (cakisma) throw new Error('Bu e-posta başka bir hesapta kayıtlı.');
  }

  var onceki = String(k.kayit.eposta || '');
  if (onceki.toLowerCase() === eposta) return { mesaj: 'E-posta zaten bu.', eposta: eposta };

  guncelle(k.tablo, k.kayit._satir, { eposta: eposta });
  log(k.ad, 'eposta_guncelle', eposta ? (onceki ? 'değiştirildi' : 'eklendi') : 'kaldırıldı');
  return {
    mesaj: eposta
      ? (onceki ? 'E-postan güncellendi. Bildirimler artık bu adrese gelecek.'
                : 'E-postan kaydedildi. Yeni çalışma ve etkinliklerde bildirim alacaksın.')
      : 'E-postan kaldırıldı. Artık bildirim maili almayacaksın.',
    eposta: eposta
  };
}

// ---------- Üye <-> Kaptan dönüşümü (admin ve yönetici) ----------

/**
 * Bir üyeyi kaptan yapar. Satır Uyeler'den Yetkililer'e TAŞINIR; id, şifre
 * özeti, salt, kullanıcı adı ve e-posta aynen korunur. id aynı kaldığı için
 * geçmiş yoklama ve mazeret kayıtları bağlı kalmaya devam eder.
 */
function kaptanYap(d) {
  var k = kaptanAtamaGerek(d.token);
  var id = String(d.uyeId || '');
  var u = satirlar(TABS.UYELER).filter(function (x) { return String(x.id) === id; })[0];
  if (!u) throw new Error('Üye bulunamadı. Zaten kaptan veya yönetici olabilir.');
  if (satirlar(TABS.YETKILILER).filter(function (y) { return String(y.id) === id; })[0]) {
    throw new Error('Bu kişi zaten yetkili listesinde.');
  }

  ekle(TABS.YETKILILER, {
    id: id, ad: u.ad, soyad: u.soyad,
    eposta: String(u.eposta || ''), kullanici_adi: String(u.kullanici_adi || ''),
    sifre_hash: String(u.sifre_hash || ''), salt: String(u.salt || ''),
    rol: ROL.KAPTAN, aktif: String(u.aktif) === 'false' ? 'false' : 'true',
    uye_takibi: 'true',            // kaptanda kendi katılımı daima açık
    olusturma: String(u.olusturma || zamanMetin(simdi())),
    ekleyen: k.ad,
    etkinlik_yetkisi: 'false', mazeret_yetkisi: 'false'
  });
  sil(TABS.UYELER, u._satir);

  log(k.ad, 'kaptan_yap', u.ad + ' ' + u.soyad);
  return { mesaj: u.ad + ' ' + u.soyad + ' artık kaptan. Şifresi ve katılım geçmişi aynen korundu.' };
}

/** Kaptanı tekrar üye yapar. Admin ve yöneticiye dokunmaz. */
function uyeYap(d) {
  var k = kaptanAtamaGerek(d.token);
  var id = String(d.yetkiliId || '');
  var y = satirlar(TABS.YETKILILER).filter(function (x) { return String(x.id) === id; })[0];
  if (!y) throw new Error('Yetkili bulunamadı.');
  if (String(y.rol) !== ROL.KAPTAN) {
    throw new Error('Yalnızca kaptanlar üyeliğe çevrilebilir. ' + (ROL_ADI[String(y.rol)] || 'Bu rol') +
                    ' için rolü Yetkililer sekmesinden değiştir.');
  }
  if (id === k.id) throw new Error('Kendi rolünü değiştiremezsin.');

  ekle(TABS.UYELER, {
    id: id, ad: y.ad, soyad: y.soyad,
    eposta: String(y.eposta || ''), kullanici_adi: String(y.kullanici_adi || ''),
    sifre_hash: String(y.sifre_hash || ''), salt: String(y.salt || ''),
    aktif: String(y.aktif) === 'false' ? 'false' : 'true',
    olusturma: String(y.olusturma || zamanMetin(simdi())),
    ekleyen: k.ad
  });
  sil(TABS.YETKILILER, y._satir);

  log(k.ad, 'uye_yap', y.ad + ' ' + y.soyad);
  return { mesaj: y.ad + ' ' + y.soyad + ' artık üye. Şifresi ve katılım geçmişi aynen korundu.' };
}

// ---------- Üyelerin kendi kaydı (açık uç, token istemez) ----------

/** Kayıt sayfası açılırken: kayıt açık mı, takım adı ne? Kod burada DÖNMEZ. */
function kayitDurumu() {
  return {
    acik: String(ayarOku('kayit_acik')) === 'true',
    takim: ayarOku('takim_adi') || 'Takım',
    kodVar: String(ayarOku('kayit_kodu') || '').length > 0
  };
}

/**
 * Üye kendi hesabını oluşturur. Takım kodu doğruysa hesap anında aktif olur.
 * Kod denemelerini sınırlamak için başarısız denemeler loglanır.
 */
function kendiKaydol(d) {
  if (String(ayarOku('kayit_acik')) !== 'true') {
    throw new Error('Kayıt şu anda kapalı. Takım yöneticinle görüş.');
  }
  var kod = String(ayarOku('kayit_kodu') || '');
  if (!kod) throw new Error('Takım kodu tanımlanmamış. Takım yöneticinle görüş.');
  if (String(d.kod || '').trim() !== kod) {
    log('(kayıt)', 'kayit_kod_hatali', String(d.ad || '') + ' ' + String(d.soyad || ''));
    throw new Error('Takım kodu yanlış.');
  }

  var ad = String(d.ad || '').trim(), soyad = String(d.soyad || '').trim();
  var sifre = String(d.sifre || ''), eposta = String(d.eposta || '').trim().toLowerCase();
  var ka = String(d.kullaniciAdi || '').trim().toLowerCase();
  if (!ad || !soyad) throw new Error('Ad ve soyad zorunlu.');
  if (sifre.length < 6) throw new Error('Şifre en az 6 karakter olmalı.');
  if (eposta && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(eposta)) throw new Error('Geçerli bir e-posta gir.');

  var uyeler = satirlar(TABS.UYELER);
  if (uyeler.filter(function (u) {
    return (u.ad + ' ' + u.soyad).toLocaleLowerCase('tr') === (ad + ' ' + soyad).toLocaleLowerCase('tr');
  })[0]) throw new Error('Bu isimde bir üye zaten kayıtlı. Zaten kaydolduysan giriş yap; olmadıysa yöneticine söyle.');

  if (eposta && (uyeler.filter(function (u) { return String(u.eposta).toLowerCase() === eposta; })[0] ||
                 satirlar(TABS.YETKILILER).filter(function (y) { return String(y.eposta).toLowerCase() === eposta; })[0])) {
    throw new Error('Bu e-posta zaten kayıtlı.');
  }

  var kullanilan = tumKullaniciAdlari();
  if (ka) {
    if (!/^[a-z0-9._-]{3,24}$/.test(ka)) throw new Error('Kullanıcı adı 3-24 karakter olmalı; harf, rakam, nokta, tire ve alt çizgi kullanabilirsin.');
    if (kullanilan[ka]) throw new Error('Bu kullanıcı adı alınmış, başka bir tane seç.');
  } else {
    ka = benzersizKullaniciAdi(kullaniciAdiUret(ad, soyad, eposta), kullanilan);
  }

  var salt = Utilities.getUuid();
  ekle(TABS.UYELER, {
    id: yeniId('u'), ad: ad, soyad: soyad, eposta: eposta, kullanici_adi: ka,
    sifre_hash: sifreHash(sifre, salt), salt: salt, aktif: 'true',
    olusturma: zamanMetin(simdi()), ekleyen: 'Kendi kaydı'
  });
  log(ad + ' ' + soyad, 'kayit_ol', 'kullanıcı adı: ' + ka + (eposta ? ' · e-posta var' : ' · e-posta yok'));
  return { mesaj: 'Hesabın oluşturuldu. Kullanıcı adın: ' + ka, kullaniciAdi: ka };
}

function girisYap(d) {
  var k = String(d.kullanici || '').trim().toLowerCase();
  var sifre = String(d.sifre || '');
  if (!k) throw new Error('E-posta veya kullanıcı adı gir.');
  if (!sifre) throw new Error('Şifre gir.');

  function esles(r) {
    return String(r.eposta || '').trim().toLowerCase() === k ||
           String(r.kullanici_adi || '').trim().toLowerCase() === k;
  }

  var y = satirlar(TABS.YETKILILER).filter(esles)[0];
  if (y) {
    if (String(y.aktif) === 'false') throw new Error('Bu hesap pasif durumda.');
    if (sifreHash(sifre, y.salt) !== String(y.sifre_hash)) { log(k, 'giris_hata', 'yetkili şifre'); throw new Error('Kullanıcı adı veya şifre hatalı.'); }
    var ad = y.ad + ' ' + y.soyad;
    log(ad, 'giris', String(y.rol));
    return {
      token: tokenUret({ rol: String(y.rol), id: y.id, ad: ad }),
      rol: String(y.rol), rolAdi: ROL_ADI[String(y.rol)] || String(y.rol),
      ad: ad, takim: ayarOku('takim_adi'),
      yetkiler: yetkiler(String(y.rol), y)
    };
  }

  var u = satirlar(TABS.UYELER).filter(esles)[0];
  if (!u) { log(k, 'giris_hata', 'bulunamadı'); throw new Error('Kullanıcı adı veya şifre hatalı.'); }
  if (String(u.aktif) === 'false') throw new Error('Bu hesap pasif durumda.');
  if (sifreHash(sifre, u.salt) !== String(u.sifre_hash)) { log(k, 'giris_hata', 'üye şifre'); throw new Error('Kullanıcı adı veya şifre hatalı.'); }
  var uad = u.ad + ' ' + u.soyad;
  log(uad, 'giris', 'üye');
  return {
    token: tokenUret({ rol: ROL.UYE, id: u.id, ad: uad }),
    rol: ROL.UYE, rolAdi: ROL_ADI.uye, ad: uad, takim: ayarOku('takim_adi'),
    yetkiler: yetkiler(ROL.UYE, u)
  };
}

function oturumBilgisi(d) {
  var k = kimlik(d.token);
  return {
    rol: k.rol, rolAdi: ROL_ADI[k.rol] || k.rol, ad: k.ad,
    takim: ayarOku('takim_adi'), yetkiler: yetkiler(k.rol, k.kayit)
  };
}

// ====================== 8) KATILIMCILAR & HESAPLAMA ======================
/** Yoklamaya dahil olan herkes: aktif üyeler + katılım takibi açık kaptanlar. */
function katilimcilar() {
  var liste = satirlar(TABS.UYELER)
    .filter(function (u) { return String(u.aktif) !== 'false'; })
    .map(function (u) {
      return { id: String(u.id), ad: u.ad, soyad: u.soyad, tamAd: u.ad + ' ' + u.soyad,
               eposta: String(u.eposta || ''), kullanici_adi: String(u.kullanici_adi || ''),
               kaynak: 'uye', ekleyen: String(u.ekleyen || ''), _satir: u._satir };
    });
  satirlar(TABS.YETKILILER)
    .filter(function (y) { return String(y.rol) === ROL.KAPTAN && String(y.aktif) !== 'false'; })
    .forEach(function (y) {
      liste.push({ id: String(y.id), ad: y.ad, soyad: y.soyad, tamAd: y.ad + ' ' + y.soyad,
                   eposta: String(y.eposta || ''), kullanici_adi: String(y.kullanici_adi || ''),
                   kaynak: 'kaptan', ekleyen: String(y.ekleyen || ''), _satir: y._satir });
    });
  return liste.sort(function (a, b) { return a.tamAd.localeCompare(b.tamAd, 'tr'); });
}

function varsayilanPencere() { return Number(ayarOku('mazeret_pencere_saat') || SETUP.MAZERET_PENCERE_SAAT); }

function calismaDetay(c) {
  var bit = birlestir(c.tarih, c.bitis), bas = birlestir(c.tarih, c.baslangic);
  // Sheets bu hücreyi çoğu zaman tarih DEĞERİ olarak saklar; metne çevirmeden
  // okumaya çalışmak sessizce "mazeret kapalı" sonucunu veriyordu.
  var sonMetin = Object.prototype.toString.call(c.mazeret_son) === '[object Date]'
    ? zamanMetin(c.mazeret_son)
    : String(c.mazeret_son || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(sonMetin)) {
    sonMetin = zamanMetin(new Date(bit.getTime() + varsayilanPencere() * 3600000));
  }
  var son = metinZaman(sonMetin), n = simdi().getTime();
  return {
    id: String(c.id), tarih: gunduzTarih(c.tarih),
    baslangic: saatMetin(c.baslangic), bitis: saatMetin(c.bitis),
    baslik: c.baslik || 'Takım Çalışması', aciklama: c.aciklama || '',
    gecti: n > bit.getTime(), basladi: n >= bas.getTime(),
    mazeretSon: sonMetin, mazeretAcik: n <= son.getTime(),
    // Mutlak zaman damgaları: arayüz bunları tarayıcının saat dilimine çevirir
    basISO: isoUTC(bas), bitISO: isoUTC(bit), mazeretSonISO: isoUTC(son),
    olusturan: String(c.olusturan || ''), _satir: c._satir
  };
}

/**
 * calisma_id + uye_id -> kayıt dizini kurar. Eskiden her sorgu için tüm dizi
 * baştan taranıyordu; 100+ çalışma × onlarca üyede bu kare karmaşıklık demekti.
 */
function dizinle(kayitlar) {
  var h = {};
  (kayitlar || []).forEach(function (x) {
    h[String(x.calisma_id) + '|' + String(x.uye_id)] = x;
  });
  return h;
}
function yoklamaDurumu(cId, uId, yoklamalar, mazeretler) {
  return yoklamaDurumuDizin(cId, uId,
    yoklamalar && yoklamalar._dizin ? yoklamalar._dizin : dizinle(yoklamalar),
    mazeretler && mazeretler._dizin ? mazeretler._dizin : dizinle(mazeretler));
}
function yoklamaDurumuDizin(cId, uId, yDizin, mDizin) {
  var k = String(cId) + '|' + String(uId);
  var y = yDizin[k], m = mDizin[k];
  if (y && String(y.durum) === DURUM.VAR) return DURUM.VAR;
  if (m && String(m.durum) === MAZERET_DURUM.ONAYLANDI) return DURUM.MAZERETLI;
  if (y && String(y.durum) === DURUM.MAZERETLI) return DURUM.MAZERETLI;
  return DURUM.YOK;
}

function istatistik(uId, calismalar, yoklamalar, mazeretler) {
  var yD = yoklamalar._dizin || (yoklamalar._dizin = dizinle(yoklamalar));
  var mD = mazeretler._dizin || (mazeretler._dizin = dizinle(mazeretler));
  var v = 0, yk = 0, mz = 0, toplam = 0;
  calismalar.forEach(function (c) {
    if (!c.gecti) return;
    toplam++;
    var d = yoklamaDurumuDizin(c.id, uId, yD, mD);
    if (d === DURUM.VAR) v++; else if (d === DURUM.MAZERETLI) mz++; else yk++;
  });
  var g = v + yk;
  return { toplam: toplam, var: v, yok: yk, mazeretli: mz,
           oran: g > 0 ? Math.round(v / g * 1000) / 10 : null,
           genelOran: toplam > 0 ? Math.round(v / toplam * 1000) / 10 : null };
}

// ====================== 9) YETKİLİ PANELİ ======================
function yetkiliPanel(d) {
  var k = kimlik(d.token);
  var Y = yetkiler(k.rol, k.kayit);
  if (!Y.takvimYonetebilir && !Y.yoklamaAlabilir) throw new Error('Bu panele erişim yetkin yok.');

  var calismalar = satirlar(TABS.CALISMA).map(calismaDetay)
    .sort(function (a, b) { return (b.tarih + b.baslangic).localeCompare(a.tarih + a.baslangic); });

  var cevap = {
    takim: ayarOku('takim_adi'),
    benim: { ad: k.ad, rol: k.rol, rolAdi: ROL_ADI[k.rol], eposta: String(k.kayit.eposta || ''), kullanici_adi: String(k.kayit.kullanici_adi || '') },
    yetkiler: Y, calismalar: calismalar,
    program: JSON.parse(ayarOku('program') || '[]'),
    tatiller: tatilleri(),
    pencereSaat: varsayilanPencere(),
    takimSaatDilimi: tz(), sunucuZamani: isoUTC(simdi()),
    sezon: sezonListesi(), kategoriler: KATEGORI,
    bugun: tarihMetin(simdi()), rolAdlari: ROL_ADI
  };
  // Takım kodu yalnızca ayarları değiştirebilenlere gider
  if (Y.ayarDegistirebilir) {
    cevap.kayitAcik = String(ayarOku('kayit_acik')) === 'true';
    cevap.kayitKodu = ayarOku('kayit_kodu') || '';
  }

  // Kaptan (bölüm şefi): takvim; mazeret onay izni varsa mazeret listesi de
  if (!Y.yoklamaAlabilir) {
    if (Y.mazeretKararVerebilir) mazeretListeleriniEkle(cevap, calismalar);
    return cevap;
  }

  var kisiler = katilimcilar();
  var yoklamalar = satirlar(TABS.YOKLAMA), mazeretler = satirlar(TABS.MAZERET);

  cevap.uyeler = kisiler.map(function (u) {
    return { id: u.id, ad: u.ad, soyad: u.soyad, tamAd: u.tamAd, eposta: u.eposta,
             kullanici_adi: u.kullanici_adi, kaynak: u.kaynak, aktif: true, ekleyen: u.ekleyen,
             ist: istatistik(u.id, calismalar, yoklamalar, mazeretler) };
  });

  // Pasif üyeler de listede görünsün (işlem yapılabilsin)
  satirlar(TABS.UYELER).filter(function (u) { return String(u.aktif) === 'false'; }).forEach(function (u) {
    cevap.uyeler.push({ id: String(u.id), ad: u.ad, soyad: u.soyad, tamAd: u.ad + ' ' + u.soyad,
      eposta: String(u.eposta || ''), kullanici_adi: String(u.kullanici_adi || ''), kaynak: 'uye',
      aktif: false, ekleyen: String(u.ekleyen || ''),
      ist: istatistik(String(u.id), calismalar, yoklamalar, mazeretler) });
  });

  var secili = d.calismaId ? calismalar.filter(function (c) { return c.id === String(d.calismaId); })[0]
                           : (calismalar.filter(function (c) { return c.gecti; })[0] || calismalar[0]);
  cevap.secili = secili || null;
  cevap.tablo = [];
  if (secili) {
    cevap.tablo = kisiler.map(function (u) {
      var y = yoklamalar.filter(function (x) { return String(x.calisma_id) === secili.id && String(x.uye_id) === u.id; })[0];
      var m = mazeretler.filter(function (x) { return String(x.calisma_id) === secili.id && String(x.uye_id) === u.id; })[0];
      return { uyeId: u.id, tamAd: u.tamAd, kaynak: u.kaynak,
               isaret: y ? String(y.durum) : DURUM.BOS,
               nihai: yoklamaDurumu(secili.id, u.id, yoklamalar, mazeretler),
               isaretleyen: y ? String(y.isaretleyen || '') : '',
               mazeret: m ? { id: String(m.id), gerekce: m.gerekce, durum: String(m.durum), gonderim: String(m.gonderim) } : null };
    });
  }

  mazeretListeleriniEkle(cevap, calismalar);

  if (Y.yetkiliAtayabilir) {
    cevap.yetkililer = satirlar(TABS.YETKILILER).map(function (y) {
      return { id: String(y.id), ad: y.ad, soyad: y.soyad, tamAd: y.ad + ' ' + y.soyad,
               eposta: String(y.eposta), kullanici_adi: String(y.kullanici_adi || ''),
               rol: String(y.rol), rolAdi: ROL_ADI[String(y.rol)] || String(y.rol),
               aktif: String(y.aktif) !== 'false', uyeTakibi: String(y.uye_takibi) === 'true',
               etkinlikYetkisi: String(y.etkinlik_yetkisi) === 'true',
               mazeretYetkisi: String(y.mazeret_yetkisi) === 'true',
               olusturma: String(y.olusturma || ''), kendisi: String(y.id) === String(k.id) };
    }).sort(function (a, b) {
      var s = { admin: 0, yonetici: 1, kaptan: 2 };
      if (s[a.rol] !== s[b.rol]) return s[a.rol] - s[b.rol];
      return a.tamAd.localeCompare(b.tamAd, 'tr');
    });
  }
  if (Y.ayarDegistirebilir) {
    cevap.ayarlar = { takim_adi: ayarOku('takim_adi'), mazeret_pencere_saat: varsayilanPencere(),
                      site_adresi: ayarOku('site_adresi'), program: JSON.parse(ayarOku('program') || '[]') };
  }
  return cevap;
}

// ---------- Yetkili yönetimi (SADECE ADMIN) ----------
function yetkiliEkle(d) {
  var k = adminGerek(d.token);
  var ad = String(d.ad || '').trim(), soyad = String(d.soyad || '').trim();
  var eposta = String(d.eposta || '').trim().toLowerCase(), sifre = String(d.sifre || '');
  var rol = [ROL.ADMIN, ROL.YONETICI, ROL.KAPTAN].indexOf(d.rol) >= 0 ? d.rol : ROL.YONETICI;

  if (!ad || !soyad) throw new Error('Ad ve soyad zorunlu.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(eposta)) throw new Error('Geçerli bir e-posta adresi gir.');
  if (sifre.length < 6) throw new Error('Şifre en az 6 karakter olmalı.');
  var kullanilan = tumKullaniciAdlari();
  if (satirlar(TABS.YETKILILER).filter(function (y) { return String(y.eposta).trim().toLowerCase() === eposta; })[0] ||
      satirlar(TABS.UYELER).filter(function (u) { return String(u.eposta).trim().toLowerCase() === eposta; })[0]) {
    throw new Error('Bu e-posta zaten kayıtlı.');
  }
  var ka = String(d.kullaniciAdi || '').trim().toLowerCase() || kullaniciAdiUret(ad, soyad, eposta);
  if (kullanilan[ka]) throw new Error('Bu kullanıcı adı zaten kullanılıyor: ' + ka);

  var salt = Utilities.getUuid();
  ekle(TABS.YETKILILER, {
    id: yeniId(rol.charAt(0)), ad: ad, soyad: soyad, eposta: eposta, kullanici_adi: ka,
    sifre_hash: sifreHash(sifre, salt), salt: salt, rol: rol, aktif: 'true',
    uye_takibi: (rol === ROL.KAPTAN) ? 'true' : 'false',
    etkinlik_yetkisi: (rol === ROL.KAPTAN && d.etkinlikYetkisi) ? 'true' : 'false',
    mazeret_yetkisi: (rol === ROL.KAPTAN && d.mazeretYetkisi) ? 'true' : 'false',
    olusturma: zamanMetin(simdi()), ekleyen: k.ad
  });
  log(k.ad, 'yetkili_ekle', ROL_ADI[rol] + ': ' + ad + ' ' + soyad);

  try {
    MailApp.sendEmail({
      to: eposta, subject: '[' + ayarOku('takim_adi') + '] ' + ROL_ADI[rol] + ' olarak atandın',
      htmlBody: '<p>Merhaba ' + kacir(ad) + ',</p><p><b>' + kacir(ayarOku('takim_adi')) +
        '</b> yoklama sisteminde <b>' + ROL_ADI[rol] + '</b> olarak yetkilendirildin.</p>' +
        '<p>Giriş: <b>' + kacir(eposta) + '</b> (veya kullanıcı adı: <b>' + kacir(ka) + '</b>)<br>Şifreni ' + kacir(k.ad) + ' iletecek.</p>' +
        (ayarOku('site_adresi') ? '<p><a href="' + kacir(ayarOku('site_adresi')) + '">Sisteme git</a></p>' : '')
    });
  } catch (e) { log('sistem', 'mail_hata', e.message); }
  return { mesaj: ad + ' ' + soyad + ' — ' + ROL_ADI[rol] + ' olarak eklendi.' };
}

function yetkiliGuncelle(d) {
  var k = adminGerek(d.token);
  var y = satirlar(TABS.YETKILILER).filter(function (x) { return String(x.id) === String(d.yetkiliId); })[0];
  if (!y) throw new Error('Yetkili bulunamadı.');
  var yeni = {};
  if (d.ad) yeni.ad = String(d.ad).trim();
  if (d.soyad) yeni.soyad = String(d.soyad).trim();
  if (d.eposta) {
    var e = String(d.eposta).trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error('Geçerli bir e-posta gir.');
    yeni.eposta = e;
  }
  if (d.kullaniciAdi) {
    var ka = String(d.kullaniciAdi).trim().toLowerCase();
    if (tumKullaniciAdlari(y.id)[ka]) throw new Error('Bu kullanıcı adı kullanılıyor.');
    yeni.kullanici_adi = ka;
  }
  if (d.sifre) {
    if (String(d.sifre).length < 6) throw new Error('Şifre en az 6 karakter olmalı.');
    var s = Utilities.getUuid(); yeni.salt = s; yeni.sifre_hash = sifreHash(String(d.sifre), s);
  }
  if (d.rol !== undefined) {
    var r = [ROL.ADMIN, ROL.YONETICI, ROL.KAPTAN].indexOf(d.rol) >= 0 ? d.rol : ROL.YONETICI;
    if (String(y.rol) === ROL.ADMIN && r !== ROL.ADMIN) sonAdminKontrol(y.id);
    yeni.rol = r;
    yeni.uye_takibi = (r === ROL.KAPTAN) ? 'true' : 'false';
    if (r !== ROL.KAPTAN) { yeni.etkinlik_yetkisi = 'false'; yeni.mazeret_yetkisi = 'false'; }
  }
  // uye_takibi artık opsiyon değil: kaptanlarda daima açık, rol değişiminde ayarlanır.
  if (d.etkinlikYetkisi !== undefined) {
    var hedefRol2 = yeni.rol || String(y.rol);
    if (hedefRol2 !== ROL.KAPTAN && d.etkinlikYetkisi) throw new Error('Bu izin yalnızca Kaptan rolünde açılabilir; admin ve yöneticide zaten var.');
    yeni.etkinlik_yetkisi = d.etkinlikYetkisi ? 'true' : 'false';
  }
  if (d.mazeretYetkisi !== undefined) {
    var hedefRol3 = yeni.rol || String(y.rol);
    if (hedefRol3 !== ROL.KAPTAN && d.mazeretYetkisi) throw new Error('Bu izin yalnızca Kaptan rolünde açılabilir; admin ve yöneticide zaten var.');
    yeni.mazeret_yetkisi = d.mazeretYetkisi ? 'true' : 'false';
  }
  if (d.aktif !== undefined) {
    if (String(y.id) === String(k.id) && !d.aktif) throw new Error('Kendi hesabını pasife alamazsın.');
    if (String(y.rol) === ROL.ADMIN && !d.aktif) sonAdminKontrol(y.id);
    yeni.aktif = d.aktif ? 'true' : 'false';
  }
  guncelle(TABS.YETKILILER, y._satir, yeni);
  log(k.ad, 'yetkili_guncelle', y.ad + ' ' + y.soyad);
  return { mesaj: 'Güncellendi.' };
}

function yetkiliSil(d) {
  var k = adminGerek(d.token);
  var y = satirlar(TABS.YETKILILER).filter(function (x) { return String(x.id) === String(d.yetkiliId); })[0];
  if (!y) throw new Error('Yetkili bulunamadı.');
  if (String(y.id) === String(k.id)) throw new Error('Kendi hesabını silemezsin.');
  if (String(y.rol) === ROL.ADMIN) sonAdminKontrol(y.id);
  sil(TABS.YETKILILER, y._satir);
  log(k.ad, 'yetkili_sil', y.ad + ' ' + y.soyad);
  return { mesaj: y.ad + ' ' + y.soyad + ' çıkarıldı.' };
}

function sonAdminKontrol(haric) {
  if (!satirlar(TABS.YETKILILER).filter(function (x) {
    return String(x.rol) === ROL.ADMIN && String(x.aktif) !== 'false' && String(x.id) !== String(haric);
  }).length) throw new Error('Sistemde en az bir aktif admin kalmalı.');
}

function kendiSifreDegistir(d) {
  var k = kimlik(d.token);
  if (k.rol === ROL.UYE) return uyeSifreDegistir(d);
  var y = k.kayit;
  if (sifreHash(String(d.eskiSifre || ''), y.salt) !== String(y.sifre_hash)) throw new Error('Mevcut şifre hatalı.');
  if (String(d.yeniSifre || '').length < 6) throw new Error('Yeni şifre en az 6 karakter olmalı.');
  var s = Utilities.getUuid();
  guncelle(TABS.YETKILILER, y._satir, { salt: s, sifre_hash: sifreHash(String(d.yeniSifre), s) });
  log(k.ad, 'sifre_degisti', '');
  return { mesaj: 'Şifren değiştirildi.' };
}

// ---------- Üye yönetimi (ADMIN + YÖNETİCİ) ----------
function uyeEkle(d) {
  var k = yoklamaGerek(d.token);
  var ad = String(d.ad || '').trim(), soyad = String(d.soyad || '').trim();
  var sifre = String(d.sifre || '').trim(), eposta = String(d.eposta || '').trim().toLowerCase();
  if (!ad || !soyad) throw new Error('Ad ve soyad zorunlu.');
  if (sifre.length < 4) throw new Error('Şifre en az 4 karakter olmalı.');
  if (eposta && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(eposta)) throw new Error('Geçerli bir e-posta gir.');
  if (satirlar(TABS.UYELER).filter(function (u) {
    return (u.ad + ' ' + u.soyad).toLocaleLowerCase('tr') === (ad + ' ' + soyad).toLocaleLowerCase('tr');
  })[0]) throw new Error('Bu isimde bir üye zaten var.');
  if (eposta && (satirlar(TABS.UYELER).filter(function (u) { return String(u.eposta).toLowerCase() === eposta; })[0] ||
                 satirlar(TABS.YETKILILER).filter(function (y) { return String(y.eposta).toLowerCase() === eposta; })[0])) {
    throw new Error('Bu e-posta zaten kayıtlı.');
  }

  var kullanilan = tumKullaniciAdlari();
  var ka = String(d.kullaniciAdi || '').trim().toLowerCase();
  if (ka && kullanilan[ka]) throw new Error('Bu kullanıcı adı kullanılıyor: ' + ka);
  if (!ka) ka = benzersizKullaniciAdi(kullaniciAdiUret(ad, soyad, eposta), kullanilan);

  var salt = Utilities.getUuid();
  ekle(TABS.UYELER, {
    id: yeniId('u'), ad: ad, soyad: soyad, eposta: eposta, kullanici_adi: ka,
    sifre_hash: sifreHash(sifre, salt), salt: salt, aktif: 'true',
    olusturma: zamanMetin(simdi()), ekleyen: k.ad
  });
  log(k.ad, 'uye_ekle', ad + ' ' + soyad);
  return { mesaj: ad + ' ' + soyad + ' eklendi. Kullanıcı adı: ' + ka, kullaniciAdi: ka };
}

function uyeGuncelle(d) {
  var k = yoklamaGerek(d.token);
  var u = satirlar(TABS.UYELER).filter(function (x) { return String(x.id) === String(d.uyeId); })[0];
  if (!u) throw new Error('Üye bulunamadı.');
  var yeni = {};
  if (d.ad) yeni.ad = String(d.ad).trim();
  if (d.soyad) yeni.soyad = String(d.soyad).trim();
  if (d.eposta !== undefined) {
    var e = String(d.eposta).trim().toLowerCase();
    if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error('Geçerli bir e-posta gir.');
    yeni.eposta = e;
  }
  if (d.kullaniciAdi) {
    var ka = String(d.kullaniciAdi).trim().toLowerCase();
    if (tumKullaniciAdlari(u.id)[ka]) throw new Error('Bu kullanıcı adı kullanılıyor.');
    yeni.kullanici_adi = ka;
  }
  if (d.aktif !== undefined) yeni.aktif = d.aktif ? 'true' : 'false';
  if (d.sifre) {
    if (String(d.sifre).length < 4) throw new Error('Şifre en az 4 karakter olmalı.');
    var s = Utilities.getUuid(); yeni.salt = s; yeni.sifre_hash = sifreHash(String(d.sifre), s);
  }
  guncelle(TABS.UYELER, u._satir, yeni);
  log(k.ad, 'uye_guncelle', u.ad + ' ' + u.soyad);
  return { mesaj: 'Üye güncellendi.' };
}

function uyeSil(d) {
  var k = yoklamaGerek(d.token);
  var u = satirlar(TABS.UYELER).filter(function (x) { return String(x.id) === String(d.uyeId); })[0];
  if (!u) throw new Error('Üye bulunamadı.');
  satirlar(TABS.YOKLAMA).filter(function (y) { return String(y.uye_id) === String(d.uyeId); })
    .sort(function (a, b) { return b._satir - a._satir; }).forEach(function (y) { sil(TABS.YOKLAMA, y._satir); });
  satirlar(TABS.MAZERET).filter(function (m) { return String(m.uye_id) === String(d.uyeId); })
    .sort(function (a, b) { return b._satir - a._satir; }).forEach(function (m) { sil(TABS.MAZERET, m._satir); });
  sil(TABS.UYELER, u._satir);
  log(k.ad, 'uye_sil', u.ad + ' ' + u.soyad);
  return { mesaj: u.ad + ' ' + u.soyad + ' silindi.' };
}

// ---------- Takvim (ADMIN + YÖNETİCİ + KAPTAN) ----------
function calismaEkle(d) {
  var k = takvimGerek(d.token);
  var tarih = String(d.tarih || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) throw new Error('Tarih YYYY-AA-GG olmalı.');
  var bas = String(d.baslangic || '16:30').slice(0, 5), bit = String(d.bitis || '17:30').slice(0, 5);
  if (!/^\d{2}:\d{2}$/.test(bas) || !/^\d{2}:\d{2}$/.test(bit)) throw new Error('Saatler SS:DD olmalı.');
  if (bit <= bas) throw new Error('Bitiş saati başlangıçtan sonra olmalı.');
  if (satirlar(TABS.CALISMA).filter(function (c) {
    return gunduzTarih(c.tarih) === tarih && saatMetin(c.baslangic) === bas;
  })[0]) throw new Error('Bu tarih ve saatte bir çalışma zaten var.');

  var son = mazeretSonHesapla(d.mazeretSon, tarih, bit);
  var c = { id: yeniId('c'), tarih: tarih, baslangic: bas, bitis: bit,
            baslik: String(d.baslik || 'Takım Çalışması').trim(),
            aciklama: String(d.aciklama || '').trim(), mazeret_son: son,
            olusturma: zamanMetin(simdi()), olusturan: k.ad };
  ekle(TABS.CALISMA, c);
  log(k.ad, 'calisma_ekle', tarih + ' ' + bas);

  var bildirim = d.bildirimGonder !== false ? yeniCalismaBildirimi([c], k.ad) : 0;
  return { id: c.id, mesaj: 'Çalışma eklendi: ' + tarih + ' ' + bas + '-' + bit +
           (bildirim ? ' · ' + bildirim + ' kişiye bildirim gönderildi' : '') };
}

function calismaGuncelle(d) {
  var k = takvimGerek(d.token);
  var c = satirlar(TABS.CALISMA).filter(function (x) { return String(x.id) === String(d.calismaId); })[0];
  if (!c) throw new Error('Çalışma bulunamadı.');
  var yeni = {};
  if (d.baslik) yeni.baslik = String(d.baslik).trim();
  if (d.aciklama !== undefined) yeni.aciklama = String(d.aciklama).trim();
  if (d.baslangic) yeni.baslangic = String(d.baslangic).slice(0, 5);
  if (d.bitis) yeni.bitis = String(d.bitis).slice(0, 5);
  if (d.mazeretSon) {
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(String(d.mazeretSon))) throw new Error('Mazeret son tarihi YYYY-AA-GG SS:DD olmalı.');
    yeni.mazeret_son = String(d.mazeretSon);
  }
  guncelle(TABS.CALISMA, c._satir, yeni);
  log(k.ad, 'calisma_guncelle', gunduzTarih(c.tarih));
  return { mesaj: 'Çalışma güncellendi.' };
}

function calismaSil(d) {
  var k = takvimGerek(d.token);
  var c = satirlar(TABS.CALISMA).filter(function (x) { return String(x.id) === String(d.calismaId); })[0];
  if (!c) throw new Error('Çalışma bulunamadı.');
  satirlar(TABS.YOKLAMA).filter(function (y) { return String(y.calisma_id) === String(d.calismaId); })
    .sort(function (a, b) { return b._satir - a._satir; }).forEach(function (y) { sil(TABS.YOKLAMA, y._satir); });
  satirlar(TABS.MAZERET).filter(function (m) { return String(m.calisma_id) === String(d.calismaId); })
    .sort(function (a, b) { return b._satir - a._satir; }).forEach(function (m) { sil(TABS.MAZERET, m._satir); });
  sil(TABS.CALISMA, c._satir);
  log(k.ad, 'calisma_sil', gunduzTarih(c.tarih));
  return { mesaj: 'Çalışma silindi.' };
}

function mazeretSonHesapla(verilen, tarih, bitis) {
  if (verilen) {
    var v = String(verilen).replace('T', ' ').slice(0, 16);
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(v)) throw new Error('Mazeret son tarihi YYYY-AA-GG SS:DD olmalı.');
    return v;
  }
  return zamanMetin(new Date(birlestir(tarih, bitis).getTime() + varsayilanPencere() * 3600000));
}

/** Haftalık programdan toplu üretim. Toplu üretimde bildirim maili GÖNDERİLMEZ. */
function programdanUret(d) {
  var k = takvimGerek(d.token);
  var sayac = programUret(String(d.baslangicTarih), String(d.bitisTarih), k.ad);
  var atlanan = programUret.sonAtlanan || 0;
  log(k.ad, 'program_uret', sayac + ' çalışma');
  return { mesaj: sayac + ' çalışma takvime eklendi' +
    (atlanan ? ' · ' + atlanan + ' tatil günü atlandı' : '') +
    '. (Toplu üretimde bildirim maili gönderilmez.)' };
}

/** Kayıtlı tatil aralıkları. */
function tatilleri() {
  try {
    var t = JSON.parse(ayarOku('tatiller') || '[]');
    return (t instanceof Array) ? t : [];
  } catch (e) { return []; }
}
/** Verilen gün (yyyy-MM-dd) bir tatile denk geliyorsa tatilin adını döner. */
function tatilAdi(gun, liste) {
  var t = liste || tatilleri();
  for (var i = 0; i < t.length; i++) {
    var b = String(t[i].bas || ''), s2 = String(t[i].bit || b);
    if (b && gun >= b && gun <= s2) return String(t[i].ad || 'Tatil');
  }
  return '';
}

/**
 * Haftalık programı (varsayılan: Pazartesi ve Cuma 16:30–17:30, Türkiye saati)
 * verilen tarih aralığına gerçek çalışma olarak yazar. Aynı gün+saat varsa atlar.
 * Yetki kontrolü yapmaz — çağıran taraf yapar.
 */
function programUret(basTarih, bitTarih, ekleyenAd) {
  var program = JSON.parse(ayarOku('program') || '[]');
  if (!program.length) throw new Error('Haftalık program tanımlı değil.');
  var bas = new Date(basTarih + 'T12:00:00Z');
  var bit = new Date(bitTarih + 'T12:00:00Z');
  if (isNaN(bas.getTime()) || isNaN(bit.getTime()) || bit < bas) throw new Error('Tarih aralığı geçersiz.');
  if ((bit - bas) / 86400000 > 400) throw new Error('Aralık en fazla 400 gün olabilir.');

  var mevcut = {};
  satirlar(TABS.CALISMA).forEach(function (c) { mevcut[gunduzTarih(c.tarih) + '|' + saatMetin(c.baslangic)] = true; });

  var tatilListesi = tatilleri();
  var yeniler = [], atlanan = 0, g = new Date(bas.getTime());
  var z = zamanMetin(simdi());
  while (g.getTime() <= bit.getTime()) {
    var isoGun = g.getUTCDay() === 0 ? 7 : g.getUTCDay();
    var t = Utilities.formatDate(g, 'UTC', 'yyyy-MM-dd');
    if (tatilAdi(t, tatilListesi)) { atlanan++; g = new Date(g.getTime() + 86400000); continue; }
    program.forEach(function (p) {
      if (Number(p.gun) !== isoGun) return;
      var anahtar = t + '|' + p.baslangic;
      if (mevcut[anahtar]) return;
      yeniler.push({ id: yeniId('c'), tarih: t, baslangic: p.baslangic, bitis: p.bitis,
        baslik: p.baslik || 'Takım Çalışması', aciklama: '',
        mazeret_son: mazeretSonHesapla(null, t, p.bitis),
        olusturma: z, olusturan: ekleyenAd || 'Haftalık program' });
      mevcut[anahtar] = true;
    });
    g = new Date(g.getTime() + 86400000);
  }
  ekleCoklu(TABS.CALISMA, yeniler);   // tek yazma çağrısı
  programUret.sonAtlanan = atlanan;
  return yeniler.length;
}

/**
 * Tatile denk gelen ileri tarihli çalışmaları siler.
 * Yoklaması veya mazereti işlenmiş olanlara dokunmaz.
 */
function tatildekiCalismalariTemizle() {
  var tatilListesi = tatilleri();
  if (!tatilListesi.length) return { silinen: 0, korunan: 0 };
  var bugun = Utilities.formatDate(simdi(), SETUP.SAAT_DILIMI, 'yyyy-MM-dd');
  var yoklamalar = satirlar(TABS.YOKLAMA), mazeretler = satirlar(TABS.MAZERET);
  var dolu = {};
  yoklamalar.forEach(function (y) { dolu[String(y.calisma_id)] = true; });
  mazeretler.forEach(function (m) { dolu[String(m.calisma_id)] = true; });

  var silinecek = [], korunan = 0;
  satirlar(TABS.CALISMA).forEach(function (c) {
    var g = gunduzTarih(c.tarih);
    if (g <= bugun) return;
    if (!tatilAdi(g, tatilListesi)) return;
    if (dolu[String(c.id)]) { korunan++; return; }
    silinecek.push(c._satir);
  });
  silCoklu(TABS.CALISMA, silinecek);
  return { silinen: silinecek.length, korunan: korunan };
}

/** Tek tek eklenen çalışmalar için üyelere özet bildirim. */
function yeniCalismaBildirimi(calismalar, ekleyen) {
  var alicilar = katilimcilar().map(function (u) { return u.eposta; })
    .filter(function (e) { return e && e.indexOf('@') > 0; });
  if (!alicilar.length) return 0;

  var satirlarHtml = calismalar.map(function (c) {
    var son = c.mazeret_son || mazeretSonHesapla(null, c.tarih, c.bitis);
    return '<tr><td style="padding:8px 12px;border-bottom:1px solid #eee"><b>' + kacir(gunduzTarih(c.tarih)) + '</b><br>' +
      '<span style="color:#6b7280;font-size:13px">' + kacir(saatMetin(c.baslangic) + '–' + saatMetin(c.bitis) + ' · ' + (c.baslik || 'Takım Çalışması')) + '</span></td>' +
      '<td style="padding:8px 12px;border-bottom:1px solid #eee;font-size:13px;color:#6b7280">Mazeret son:<br><b style="color:#111">' + kacir(son) + '</b></td></tr>';
  }).join('');

  var html = '<div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;color:#111">' +
    '<div style="background:#0f172a;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">' +
      '<div style="font-size:12px;opacity:.7;letter-spacing:.1em;text-transform:uppercase">' + kacir(ayarOku('takim_adi')) + '</div>' +
      '<div style="font-size:21px;font-weight:700;margin-top:4px">Takvime yeni çalışma eklendi</div></div>' +
    '<div style="border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px;padding:18px 22px">' +
      '<table style="width:100%;border-collapse:collapse;font-size:15px">' + satirlarHtml + '</table>' +
      '<p style="color:#6b7280;font-size:13px;line-height:1.6;margin-top:16px">Gelemeyeceksen yukarıdaki son tarihe kadar mazeretini sistemden bildir. ' +
      'İleri tarihli çalışmalar için de şimdiden mazeret bildirebilirsin.</p>' +
      (ayarOku('site_adresi') ? '<p><a href="' + kacir(ayarOku('site_adresi')) +
        '" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:600">Takvimi aç</a></p>' : '') +
      '<p style="color:#9ca3af;font-size:12px;margin-top:14px">Ekleyen: ' + kacir(ekleyen) + '</p></div></div>';

  try {
    MailApp.sendEmail({ to: ayarOku('yonetici_eposta') || alicilar[0],
      bcc: alicilar.join(','),
      subject: '[' + ayarOku('takim_adi') + '] Yeni çalışma: ' + gunduzTarih(calismalar[0].tarih),
      htmlBody: html });
    return alicilar.length;
  } catch (e) { log('sistem', 'mail_hata', e.message); return 0; }
}

// ---------- Yoklama (ADMIN + YÖNETİCİ) ----------
function isaretle(d) {
  var k = yoklamaGerek(d.token);
  return isaretleIc(k, String(d.calismaId), String(d.uyeId), String(d.durum));
}

function isaretleIc(k, calismaId, uyeId, durum) {
  if ([DURUM.VAR, DURUM.YOK, DURUM.MAZERETLI, DURUM.BOS].indexOf(durum) < 0) throw new Error('Geçersiz durum.');
  var kilit = LockService.getScriptLock(); kilit.waitLock(20000);
  try {
    var m = satirlar(TABS.YOKLAMA).filter(function (y) {
      return String(y.calisma_id) === calismaId && String(y.uye_id) === uyeId;
    })[0];
    if (durum === DURUM.BOS) { if (m) sil(TABS.YOKLAMA, m._satir); }
    else if (m) guncelle(TABS.YOKLAMA, m._satir, { durum: durum, isaretleyen: k.ad, guncelleme: zamanMetin(simdi()) });
    else ekle(TABS.YOKLAMA, { id: yeniId('y'), calisma_id: calismaId, uye_id: uyeId,
      durum: durum, isaretleyen: k.ad, guncelleme: zamanMetin(simdi()) });
  } finally { kilit.releaseLock(); }
  return { mesaj: 'Kaydedildi.' };
}

/** Toplu işaretleme: tümü / sadece işaretsizler. */
function topluIsaretle(d) {
  var k = yoklamaGerek(d.token);
  var durum = String(d.durum);
  var calismaId = String(d.calismaId);
  var sadeceBos = d.sadeceBos !== false;
  var yoklamalar = satirlar(TABS.YOKLAMA);
  var sayac = 0;
  katilimcilar().forEach(function (u) {
    var m = yoklamalar.filter(function (y) {
      return String(y.calisma_id) === calismaId && String(y.uye_id) === u.id;
    })[0];
    if (sadeceBos && m) return;
    isaretleIc(k, calismaId, u.id, durum);
    sayac++;
  });
  log(k.ad, 'toplu_isaret', durum + ' · ' + sayac + ' kişi');
  return { mesaj: sayac + ' kişi "' + (durum === DURUM.VAR ? 'var' : durum === DURUM.YOK ? 'yok' : durum) + '" olarak işaretlendi.' };
}


/** Bekleyen ve karara bağlanmış mazeretleri panel cevabına ekler. */
function mazeretListeleriniEkle(cevap, calismalar) {
  var mazeretler = satirlar(TABS.MAZERET);
  var adlar = {};
  katilimcilar().forEach(function (u) { adlar[u.id] = u.tamAd; });
  satirlar(TABS.UYELER).forEach(function (u) { adlar[String(u.id)] = u.ad + ' ' + u.soyad; });

  cevap.bekleyenMazeretler = mazeretler.filter(function (m) { return String(m.durum) === MAZERET_DURUM.BEKLIYOR; })
    .map(function (m) {
      var c = calismalar.filter(function (x) { return x.id === String(m.calisma_id); })[0];
      return { id: String(m.id), uyeAd: adlar[String(m.uye_id)] || '(silinmiş)',
               calisma: c ? c.tarih + ' · ' + c.baslangic + '-' + c.bitis : '(silinmiş)',
               calismaTarih: c ? c.tarih : '', ileriTarihli: c ? !c.gecti : false,
               gerekce: m.gerekce, gonderim: String(m.gonderim) };
    }).sort(function (a, b) { return String(b.gonderim).localeCompare(String(a.gonderim)); });

  cevap.gecmisMazeretler = mazeretler.filter(function (m) { return String(m.durum) !== MAZERET_DURUM.BEKLIYOR; })
    .map(function (m) {
      var c = calismalar.filter(function (x) { return x.id === String(m.calisma_id); })[0];
      return { id: String(m.id), uyeAd: adlar[String(m.uye_id)] || '-', calisma: c ? c.tarih : '-',
               gerekce: m.gerekce, durum: String(m.durum),
               karar: String(m.karar_zamani || ''), kararVeren: String(m.karar_veren || '') };
    }).sort(function (a, b) { return String(b.karar).localeCompare(String(a.karar)); }).slice(0, 50);
  return cevap;
}

// ---------- Mazeret kararı (admin, yönetici, izinli kaptan) ----------
function mazeretKarar(d) {
  var k = mazeretGerek(d.token);
  return mazeretKararUygula(d.mazeretId, d.karar, k.ad);
}

function mazeretKararUygula(mazeretId, karar, kaynak) {
  if (['onayla', 'reddet'].indexOf(String(karar)) < 0) throw new Error('Geçersiz karar.');
  var m = satirlar(TABS.MAZERET).filter(function (x) { return String(x.id) === String(mazeretId); })[0];
  if (!m) throw new Error('Mazeret kaydı bulunamadı.');
  var yeniDurum = karar === 'onayla' ? MAZERET_DURUM.ONAYLANDI : MAZERET_DURUM.REDDEDILDI;
  guncelle(TABS.MAZERET, m._satir, { durum: yeniDurum, karar_zamani: zamanMetin(simdi()), karar_veren: kaynak });

  var kisi = katilimcilar().filter(function (u) { return u.id === String(m.uye_id); })[0];
  if (!kisi) {
    var u0 = satirlar(TABS.UYELER).filter(function (x) { return String(x.id) === String(m.uye_id); })[0];
    if (u0) kisi = { tamAd: u0.ad + ' ' + u0.soyad, eposta: String(u0.eposta || '') };
  }
  var uyeAd = kisi ? kisi.tamAd : '(üye)';
  log(kaynak, 'mazeret_' + yeniDurum, uyeAd);

  if (kisi && kisi.eposta) {
    try {
      MailApp.sendEmail({ to: kisi.eposta,
        subject: '[' + ayarOku('takim_adi') + '] Mazeretin ' + (karar === 'onayla' ? 'onaylandı' : 'reddedildi'),
        htmlBody: '<p>Merhaba ' + kacir(uyeAd) + ',</p><p>Bildirdiğin mazeret <b>' +
          (karar === 'onayla' ? 'onaylandı' : 'reddedildi') + '</b>.</p>' +
          '<p style="color:#555">Gerekçen: ' + kacir(m.gerekce) + '</p>' });
    } catch (e) { log('sistem', 'mail_hata', e.message); }
  }
  return { mesaj: karar === 'onayla' ? 'Mazeret onaylandı.' : 'Mazeret reddedildi.', uyeAd: uyeAd, durum: yeniDurum };
}

// ---------- Ayarlar (SADECE ADMIN) ----------
function ayarKaydet(d) {
  var k = adminGerek(d.token);
  if (d.takim_adi) ayarYaz('takim_adi', String(d.takim_adi).trim());
  if (d.site_adresi !== undefined) ayarYaz('site_adresi', String(d.site_adresi).trim());
  if (d.mazeret_pencere_saat !== undefined) {
    var s = Number(d.mazeret_pencere_saat);
    if (!(s >= 0 && s <= 8760)) throw new Error('Varsayılan pencere 0-8760 saat arasında olmalı.');
    ayarYaz('mazeret_pencere_saat', String(s));
  }
  if (d.program) {
    if (!Array.isArray(d.program)) throw new Error('Program listesi geçersiz.');
    d.program.forEach(function (p) {
      if (!(Number(p.gun) >= 1 && Number(p.gun) <= 7)) throw new Error('Gün 1-7 olmalı.');
      if (!/^\d{2}:\d{2}$/.test(p.baslangic) || !/^\d{2}:\d{2}$/.test(p.bitis)) throw new Error('Saat SS:DD olmalı.');
    });
    ayarYaz('program', JSON.stringify(d.program));
  }
  if (d.kayitAcik !== undefined) ayarYaz('kayit_acik', d.kayitAcik ? 'true' : 'false');
  if (d.kayitKodu !== undefined) {
    var kk = String(d.kayitKodu).trim();
    if (kk && kk.length < 4) throw new Error('Takım kodu en az 4 karakter olmalı.');
    ayarYaz('kayit_kodu', kk);
  }
  if (d.tatiller !== undefined) {
    if (!Array.isArray(d.tatiller)) throw new Error('Tatil listesi geçersiz.');
    var temiz = d.tatiller.map(function (t) {
      var b = String(t.bas || '').slice(0, 10), s2 = String(t.bit || '').slice(0, 10) || b;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b) || !/^\d{4}-\d{2}-\d{2}$/.test(s2)) {
        throw new Error('Tatil tarihi YYYY-AA-GG biçiminde olmalı: ' + (t.ad || b));
      }
      if (s2 < b) throw new Error('Tatil bitişi başlangıçtan önce olamaz: ' + (t.ad || b));
      return { bas: b, bit: s2, ad: String(t.ad || 'Tatil').slice(0, 80) };
    }).sort(function (a, b2) { return a.bas.localeCompare(b2.bas); });
    ayarYaz('tatiller', JSON.stringify(temiz));
  }
  log(k.ad, 'ayar_kaydet', '');
  return { mesaj: 'Ayarlar kaydedildi.' };
}


// ====================== 9b) SEZON TAKVİMİ ======================
/**
 * Sezon takvimi kaydı = yoklaması olmayan takvim girdisi.
 * Beş kategori: FRC, VEX, Hibe, Ödül, Etkinlik.
 * Yalnızca "Etkinlik" kategorisinde yoklama açılabilir.
 */
function sezonListesi() {
  var bugun = tarihMetin(simdi());
  return satirlar(TABS.SEZON).map(function (e) {
    var bas = gunduzTarih(e.baslangic);
    var bit = gunduzTarih(e.bitis) || bas;
    var kat = kategoriVar(e.kategori) ? String(e.kategori) : 'etkinlik';
    return {
      id: String(e.id), baslik: String(e.baslik || ''),
      kategori: kat, kategoriAdi: kategoriAdi(kat),
      yoklamaAcilabilir: KATEGORI[kat].yoklama,
      baslangic: bas, bitis: bit, saat: String(e.saat || ''),
      aciklama: String(e.aciklama || ''), kilometre: String(e.kilometre) === 'true',
      gecti: bit < bugun, olusturan: String(e.olusturan || '')
    };
  }).sort(function (a, b) { return a.baslangic.localeCompare(b.baslangic); });
}

function sezonDogrula(d) {
  var bas = String(d.baslangic || '').slice(0, 10);
  var bit = String(d.bitis || '').slice(0, 10) || bas;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bas)) throw new Error('Başlangıç tarihi YYYY-AA-GG olmalı.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bit)) throw new Error('Bitiş tarihi YYYY-AA-GG olmalı.');
  if (bit < bas) throw new Error('Bitiş tarihi başlangıçtan önce olamaz.');
  var baslik = String(d.baslik || '').trim();
  if (baslik.length < 2) throw new Error('Başlık gerekli.');
  return { bas: bas, bit: bit, baslik: baslik, kat: kategoriVar(d.kategori) ? d.kategori : 'etkinlik' };
}

function sezonEkle(d) {
  var k = etkinlikGerek(d.token);
  var v = sezonDogrula(d);
  var e = { id: yeniId('s'), baslik: v.baslik, kategori: v.kat, baslangic: v.bas, bitis: v.bit,
            saat: String(d.saat || '').trim(), aciklama: String(d.aciklama || '').trim(),
            kilometre: d.kilometre ? 'true' : 'false',
            olusturma: zamanMetin(simdi()), olusturan: k.ad };
  ekle(TABS.SEZON, e);
  log(k.ad, 'sezon_ekle', kategoriAdi(v.kat) + ' · ' + v.bas + ' ' + v.baslik);
  return { id: e.id, mesaj: kategoriAdi(v.kat) + ' takvimine eklendi: ' + v.baslik };
}

function sezonGuncelle(d) {
  var k = etkinlikGerek(d.token);
  var e = satirlar(TABS.SEZON).filter(function (x) { return String(x.id) === String(d.kayitId); })[0];
  if (!e) throw new Error('Takvim kaydı bulunamadı.');
  var yeni = {};
  if (d.baslik) yeni.baslik = String(d.baslik).trim();
  if (d.kategori) {
    if (!kategoriVar(d.kategori)) throw new Error('Geçersiz kategori.');
    yeni.kategori = d.kategori;
  }
  if (d.baslangic || d.bitis) {
    var v = sezonDogrula({ baslangic: d.baslangic || gunduzTarih(e.baslangic),
                           bitis: d.bitis || gunduzTarih(e.bitis),
                           baslik: d.baslik || e.baslik, kategori: d.kategori || e.kategori });
    yeni.baslangic = v.bas; yeni.bitis = v.bit;
  }
  if (d.saat !== undefined) yeni.saat = String(d.saat).trim();
  if (d.aciklama !== undefined) yeni.aciklama = String(d.aciklama).trim();
  if (d.kilometre !== undefined) yeni.kilometre = d.kilometre ? 'true' : 'false';
  guncelle(TABS.SEZON, e._satir, yeni);
  log(k.ad, 'sezon_guncelle', String(e.baslik));
  return { mesaj: 'Takvim kaydı güncellendi.' };
}

function sezonSil(d) {
  var k = etkinlikGerek(d.token);
  var e = satirlar(TABS.SEZON).filter(function (x) { return String(x.id) === String(d.kayitId); })[0];
  if (!e) throw new Error('Takvim kaydı bulunamadı.');
  sil(TABS.SEZON, e._satir);
  log(k.ad, 'sezon_sil', String(e.baslik));
  return { mesaj: 'Takvim kaydı silindi.' };
}

/**
 * Yalnızca "Etkinlik" kategorisindeki kayıtlar için yoklama açar:
 * o gün için gerçek bir çalışma oluşturur. Takvim kaydı silinmez.
 */
function sezonYoklamaAc(d) {
  var k = yoklamaGerek(d.token);
  var e = satirlar(TABS.SEZON).filter(function (x) { return String(x.id) === String(d.kayitId); })[0];
  if (!e) throw new Error('Takvim kaydı bulunamadı.');
  var kat = kategoriVar(e.kategori) ? String(e.kategori) : 'etkinlik';
  if (!KATEGORI[kat].yoklama) {
    throw new Error(kategoriAdi(kat) + ' kayıtlarında yoklama açılamaz. Yoklama yalnızca Etkinlik kategorisinde açılabilir.');
  }
  var tarih = String(d.tarih || gunduzTarih(e.baslangic)).slice(0, 10);
  var bas = String(d.baslangic || '16:30').slice(0, 5);
  var bit = String(d.bitis || '17:30').slice(0, 5);
  if (bit <= bas) throw new Error('Bitiş saati başlangıçtan sonra olmalı.');
  if (satirlar(TABS.CALISMA).filter(function (c) {
    return gunduzTarih(c.tarih) === tarih && saatMetin(c.baslangic) === bas;
  })[0]) throw new Error('Bu tarih ve saatte bir çalışma zaten var.');

  var c = { id: yeniId('c'), tarih: tarih, baslangic: bas, bitis: bit,
            baslik: String(e.baslik), aciklama: String(e.aciklama || ''),
            mazeret_son: mazeretSonHesapla(d.mazeretSon, tarih, bit),
            olusturma: zamanMetin(simdi()), olusturan: k.ad };
  ekle(TABS.CALISMA, c);
  log(k.ad, 'sezon_yoklama_ac', tarih + ' ' + e.baslik);
  var bildirim = d.bildirimGonder !== false ? yeniCalismaBildirimi([c], k.ad) : 0;
  return { id: c.id, mesaj: '"' + e.baslik + '" için yoklama açıldı: ' + tarih + ' ' + bas + '-' + bit +
           (bildirim ? ' · ' + bildirim + ' kişiye bildirim gönderildi' : '') };
}


/**
 * FRC 2027 resmi sezon takvimini tek seferde içeri aktarır (FRC ve Ödül takvimlerine).
 * Aynı başlık + tarih varsa atlar, iki kez çalıştırmak zararsızdır.
 * VEX, Hibe ve Etkinlik takvimlerini panelden kendin doldurursun.
 */
function sezonTakvimiIceAktar() {
  /* Kaynaklar:
     - luminousroboticsteam.github.io/takvim.html (takımın sezon takvimi, events.json)
     - firstinspires.org/programs/calendar (FRC 2027 resmî takvimi)
     - frc-events.firstinspires.org/team/9233 (9233'ün 2027 kayıtları: yalnızca Ankara Regional)
     FIRST'ün ilan ettiği saatler ABD Doğu Saati'dir. */
  var KAYITLAR = [
    { kat:'hibe',    bas:'2026-09-17', bit:'2026-09-17', km:false,
      ad:'3M Grant | Başlangıç', saat:'',
      not:'2026-2027 FRC ve FTC takım hibesi başvuru dönemi başlıyor.' },
    { kat:'frc',     bas:'2026-09-24', bit:'2026-09-24', km:false,
      ad:'Kit & Kickoff kayıt başlangıcı', saat:'',
      not:'1. etkinlik tercih dönemi de aynı gün açılıyor.' },
    { kat:'frc',     bas:'2026-10-01', bit:'2026-10-01', km:false,
      ad:'1. etkinlik tercih dönemi kapanışı', saat:'',
      not:'' },
    { kat:'hibe',    bas:'2026-10-01', bit:'2026-10-01', km:false,
      ad:'FIRST FRC Team Support Grant başvuruları açılıyor', saat:'',
      not:'2026-2027 FRC sezonu için ihtiyaç bazlı takım destek hibesi.' },
    { kat:'gorev',   bas:'2026-10-01', bit:'2026-10-04', km:false,
      ad:'Kickoff etkinlik alanı ziyaretleri (27 Eylül\'den beri devam ediyor)', saat:'',
      not:'İstanbul dışı etkinlik alanları (bizimki dahil) online, İstanbul içi alanlar fiziksel olarak FYF tarafından ziyaret ediliyor.' },
    { kat:'frc',     bas:'2026-10-02', bit:'2026-10-02', km:false,
      ad:'Geç kayıt başvuruları açılış', saat:'',
      not:'' },
    { kat:'ozel',    bas:'2026-10-04', bit:'2026-10-10', km:false,
      ad:'Dünya Uzay Haftası', saat:'',
      not:'Sosyal medya paylaşımı için uygun — Sputnik\'in fırlatılışı (4 Ekim) ile Dış Uzay Antlaşması\'nın (10 Ekim) yıldönümü arası.' },
    { kat:'gorev',   bas:'2026-10-09', bit:'2026-10-09', km:false,
      ad:'Genel Kontrol Toplantısı ve Sözleşme Teslimi son tarihi', saat:'19:30',
      not:'2027 Antalya Kickoff organizasyon sözleşmesinin teslimi ve genel kontrol toplantısı.' },
    { kat:'ozel',    bas:'2026-10-13', bit:'2026-10-13', km:false,
      ad:'Ada Lovelace Günü', saat:'',
      not:'Bilim ve teknolojide kadınları öne çıkaran uluslararası gün — post fikri.' },
    { kat:'frc',     bas:'2026-10-15', bit:'2026-10-15', km:false,
      ad:'2. etkinlik tercih dönemi başlangıcı', saat:'',
      not:'' },
    { kat:'hibe',    bas:'2026-10-16', bit:'2026-10-16', km:false,
      ad:'Boeing Hibesi - Başvuru İçin Son Gün', saat:'',
      not:'' },
    { kat:'hibe',    bas:'2026-10-17', bit:'2026-10-17', km:false,
      ad:'3M Grant | Son Başvuru', saat:'',
      not:'2026-2027 FRC ve FTC takım hibesi başvurularının son günü.' },
    { kat:'frc',     bas:'2026-10-22', bit:'2026-10-22', km:false,
      ad:'2. etkinlik tercih dönemi kapanışı', saat:'',
      not:'' },
    { kat:'frc',     bas:'2026-10-23', bit:'2026-10-23', km:false,
      ad:'2. geç kayıt başvuruları açılış', saat:'',
      not:'' },
    { kat:'hibe',    bas:'2026-10-25', bit:'2026-10-25', km:false,
      ad:'FIRST FRC Team Support Grant | Son Başvuru', saat:'',
      not:'2026-2027 FRC sezonu için takım destek hibesi başvurularının son günü.' },
    { kat:'odul',    bas:'2026-10-29', bit:'2026-10-29', km:false,
      ad:'Impact, Leadership & Woodie Flowers başvuruları açılış', saat:'',
      not:'Serbest Bölgesel (Unrestricted Regional) kayıtları da aynı gün açılıyor.' },
    { kat:'frc',     bas:'2026-10-30', bit:'2026-10-30', km:false,
      ad:'Gönüllü başvuruları başlangıcı', saat:'',
      not:'' },
    { kat:'frc',     bas:'2026-11-05', bit:'2026-11-05', km:false,
      ad:'Ek (bölgeler arası) etkinlik kayıt açılışı', saat:'',
      not:'' },
    { kat:'ozel',    bas:'2026-11-08', bit:'2026-11-08', km:false,
      ad:'Ulusal STEM Günü', saat:'',
      not:'Post fikri — STEM kit programından örnekler paylaşılabilir.' },
    { kat:'hibe',    bas:'2026-11-12', bit:'2026-11-12', km:false,
      ad:'FYF Hibe Başvurusunun Son Günü!', saat:'',
      not:'' },
    { kat:'frc',     bas:'2026-11-12', bit:'2026-11-12', km:false,
      ad:'Kickoff öncesi sanal kit paylaşımı', saat:'',
      not:'' },
    { kat:'gorev',   bas:'2026-11-13', bit:'2026-11-13', km:false,
      ad:'Öğle Arasına #izbirak - Stem Gaming', saat:'13:35 - 13:50',
      not:'Öğle arası B1 Mekatronik Lab önü.' },
    { kat:'gorev',   bas:'2026-11-14', bit:'2026-11-14', km:false,
      ad:'Kickoff Genel Kontrol Toplantısı + zaman çizelgesi/program kitapçığı teslimi', saat:'19:30',
      not:'Etkinliğin zaman çizelgesi ve dijital program kitapçığının FYF\'ye teslim son tarihi.' },
    { kat:'gorev',   bas:'2026-11-15', bit:'2026-11-15', km:false,
      ad:'Kickoff gönüllü/eğitmen ihtiyacı bildirim son tarihi', saat:'',
      not:'Gönüllü veya eğitmen ihtiyacın varsa FYF ile bu tarihe kadar iletişime geçilmeli; gönüllü rollerini (görev tanımı, saat şartı vb.) listeleyen form hazırlanması bekleniyor.' },
    { kat:'frc',     bas:'2026-11-17', bit:'2026-11-17', km:false,
      ad:'Kit & Kickoff kayıtları kapanış', saat:'12:00 kayıt kapanışı · 17:00 ilk etkinlik ödemesi son tarih',
      not:'Tüm etkinlik kayıtları da bugün kapanıyor.' },
    { kat:'frc',     bas:'2026-11-17', bit:'2026-11-17', km:false,
      ad:'Sezon ödemesi son gün', saat:'',
      not:'İlk regional ödemelerinin son günü.' },
    { kat:'frc',     bas:'2026-12-01', bit:'2026-12-01', km:false,
      ad:'FIRST MySite sistem yenilemesi', saat:'',
      not:'İdari/teknik bir tarih, takım için aksiyon gerektirmiyor.' },
    { kat:'gorev',   bas:'2026-12-06', bit:'2026-12-06', km:false,
      ad:'FYF Resmi Kickoff final koordinasyon toplantısı', saat:'19:30',
      not:'2027 Antalya Kickoff için FYF ile son koordinasyon görüşmesi.' },
    { kat:'ozel',    bas:'2026-12-07', bit:'2026-12-13', km:false,
      ad:'Bilgisayar Bilimleri Eğitim Haftası (Hour of Code)', saat:'',
      not:'9 Aralık, Grace Hopper\'ın doğum günü ile aynı haftaya denk gelir — kodlama/STEM içerikleri için iyi bir post dönemi.' },
    { kat:'frc',     bas:'2027-01-09', bit:'2027-01-09', km:true, 
      ad:'KICKOFF — BIOCORE™ presented by Haas', saat:'15:00–21:00 (Antalya Kickoff programı)',
      not:'Sezonun oyunu açıklanıyor. Kit parçaları değişim sistemi ve FIRST Choice öncelikli listesi de bugün başlıyor. FIRST\'ün resmi canlı yayını Türkiye saatiyle tahmini 20:00\'de.' },
    { kat:'frc',     bas:'2027-01-09', bit:'2027-01-09', km:false,
      ad:'Sanal kit paylaşımı (Virtual Kit Kickoff Release)', saat:'13:00 (ET)',
      not:'' },
    { kat:'odul',    bas:'2027-01-12', bit:'2027-01-12', km:false,
      ad:'Digital Animation Award son teslim', saat:'23:59 (ET)',
      not:'' },
    { kat:'frc',     bas:'2027-01-13', bit:'2027-01-13', km:false,
      ad:'Resmi Soru-Cevap (Q&A) açılışı', saat:'',
      not:'' },
    { kat:'frc',     bas:'2027-01-16', bit:'2027-01-16', km:false,
      ad:'Kit parçaları değişim sistemi kapanışı', saat:'',
      not:'' },
    { kat:'frc',     bas:'2027-01-18', bit:'2027-01-18', km:false,
      ad:'FIRST Choice öncelikli listesi kapanışı', saat:'',
      not:'' },
    { kat:'frc',     bas:'2027-01-21', bit:'2027-01-21', km:false,
      ad:'Ek etkinlik ödemeleri son tarih', saat:'17:00',
      not:'' },
    { kat:'frc',     bas:'2027-01-29', bit:'2027-01-29', km:false,
      ad:'FIRST Choice sipariş sistemi açılış', saat:'',
      not:'' },
    { kat:'odul',    bas:'2027-02-04', bit:'2027-02-04', km:false,
      ad:'Dean\'s List, Woodie Flowers & Leadership başvuruları kapanış', saat:'15:00',
      not:'' },
    { kat:'odul',    bas:'2027-02-11', bit:'2027-02-11', km:true, 
      ad:'FIRST Impact Award başvurusu kapanış', saat:'15:00',
      not:'Impact videosu dahil başvuru materyallerinin son teslim tarihi.' },
    { kat:'ozel',    bas:'2027-02-11', bit:'2027-02-11', km:false,
      ad:'Uluslararası Kadın ve Kızlar için Bilim Günü', saat:'',
      not:'Impact başvuru tarihiyle aynı güne denk geliyor — ikisini birlikte içerik yapmak için fırsat.' },
    { kat:'frc',     bas:'2027-02-20', bit:'2027-02-20', km:true, 
      ad:'Week Zero', saat:'',
      not:'Robotun ilk kez rakipsiz test edildiği açılış haftası.' },
    { kat:'vex',     bas:'2027-02-28', bit:'2027-02-28', km:false,
      ad:'VEX V5 Override imza etkinlik dönemi kapanışı', saat:'',
      not:'1 Ağustos 2026\'dan beri süren dönem sona eriyor; bölgesel/ulusal şampiyona planlaması bu tarihe göre yapılmalı.' },
    { kat:'frc',     bas:'2027-03-03', bit:'2027-03-07', km:false,
      ad:'1. Hafta yarışmaları', saat:'',
      not:'' },
    { kat:'frc',     bas:'2027-03-10', bit:'2027-03-14', km:false,
      ad:'2. Hafta yarışmaları', saat:'',
      not:'' },
    { kat:'ozel',    bas:'2027-03-14', bit:'2027-03-14', km:false,
      ad:'Pi Günü', saat:'',
      not:'Aynı zamanda Einstein\'ın doğum günü — matematik/mühendislik temalı post için iyi bir gün.' },
    { kat:'frc',     bas:'2027-03-17', bit:'2027-03-21', km:false,
      ad:'3. Hafta yarışmaları', saat:'',
      not:'' },
    { kat:'frc',     bas:'2027-03-19', bit:'2027-03-21', km:true, 
      ad:'FRC Ankara Regional — bizim yarışmamız', saat:'',
      not:'ODTÜ GVO Lisesi Spor Salonu, Çankaya/Ankara. Event kodu TUAK, 3. hafta. FRC 9233 Luminous’un 2027 sezonundaki tek kayıtlı etkinliği.' },
    { kat:'frc',     bas:'2027-03-24', bit:'2027-03-28', km:false,
      ad:'4. Hafta yarışmaları', saat:'',
      not:'' },
    { kat:'frc',     bas:'2027-03-26', bit:'2027-03-28', km:false,
      ad:'FRC İstanbul Regional ve Bosphorus Regional', saat:'',
      not:'' },
    { kat:'frc',     bas:'2027-03-31', bit:'2027-04-04', km:false,
      ad:'5. Hafta yarışmaları', saat:'',
      not:'31 Mart – 4 Nisan' },
    { kat:'frc',     bas:'2027-04-02', bit:'2027-04-04', km:false,
      ad:'Marmara Regional ve Haliç Regional', saat:'',
      not:'' },
    { kat:'ozel',    bas:'2027-04-03', bit:'2027-04-11', km:false,
      ad:'Ulusal Robotik Haftası', saat:'',
      not:'6. Hafta yarışmalarıyla çakışıyor — takım tanıtım içerikleri için uygun.' },
    { kat:'frc',     bas:'2027-04-07', bit:'2027-04-11', km:false,
      ad:'6. Hafta yarışmaları', saat:'',
      not:'' },
    { kat:'frc',     bas:'2027-04-09', bit:'2027-04-11', km:false,
      ad:'FRC İzmir Regional', saat:'',
      not:'' },
    { kat:'frc',     bas:'2027-04-14', bit:'2027-04-18', km:false,
      ad:'7. Hafta yarışmaları', saat:'',
      not:'' },
    { kat:'frc',     bas:'2027-04-16', bit:'2027-04-16', km:true, 
      ad:'Championship ödemesi son tarih', saat:'17:00 (ET)',
      not:'' },
    { kat:'frc',     bas:'2027-04-21', bit:'2027-04-21', km:false,
      ad:'FIRST Choice ve Q&A kapanışı', saat:'12:00',
      not:'' },
    { kat:'vex',     bas:'2027-04-27', bit:'2027-05-06', km:true, 
      ad:'VEX Robotics Dünya Şampiyonası — St. Louis, ABD', saat:'',
      not:'27 Nisan – 6 Mayıs, America\'s Center\'da 10 günlük pencerede düzenleniyor; VRC (V5) bölümünün kesin günleri açıklandığında güncellenecek. FIRST Championship ile aynı döneme denk geliyor.' },
    { kat:'frc',     bas:'2027-04-28', bit:'2027-05-01', km:true, 
      ad:'FIRST Championship — Houston, TX', saat:'',
      not:'28 Nisan – 1 Mayıs. Sezonun final etkinliği.' }
  ];

  var IMZA = 'Sezon takvimi';
  // Daha önce bu fonksiyonla eklenmiş kayıtları sil (tarihler düzeltildiği için)
  var eski = satirlar(TABS.SEZON)
    .filter(function (e) { return String(e.olusturan) === IMZA; })
    .map(function (e) { return e._satir; })
    .sort(function (a, b) { return b - a; });
  silCoklu(TABS.SEZON, eski);

  var z = zamanMetin(simdi());
  ekleCoklu(TABS.SEZON, KAYITLAR.map(function (e) {
    return { id: yeniId('s'), baslik: e.ad, kategori: e.kat,
      baslangic: e.bas, bitis: e.bit, saat: e.saat, aciklama: e.not,
      kilometre: e.km ? 'true' : 'false', olusturma: z, olusturan: IMZA };
  }));

  var m = 'SEZON TAKVİMİ İÇE AKTARILDI\n\n' +
    eski.length + ' eski kayıt silindi\n' +
    KAYITLAR.length + ' kayıt eklendi (FRC, VEX, Hibe, Ödül, Görev, Özel gün)\n\n' +
    'Ankara Regional: 19–21 Mart 2027, ODTÜ GVO Lisesi Spor Salonu.\n' +
    'Kaynak: firstinspires.org takvimi ve frc-events TUAK sayfası.';
  Logger.log(m);
  return m;
}

// ====================== 10) ÜYE / KATILIMCI PANELİ ======================
function uyePanel(d) {
  var k = katilimciGerek(d.token);
  var calismalar = satirlar(TABS.CALISMA).map(calismaDetay)
    .sort(function (a, b) { return (b.tarih + b.baslangic).localeCompare(a.tarih + a.baslangic); });
  var yoklamalar = satirlar(TABS.YOKLAMA);
  var mazeretler = satirlar(TABS.MAZERET).filter(function (m) { return String(m.uye_id) === String(k.id); });

  var liste = calismalar.map(function (c) {
    var m = mazeretler.filter(function (x) { return String(x.calisma_id) === c.id; })[0];
    var y = yoklamalar.filter(function (x) { return String(x.calisma_id) === c.id && String(x.uye_id) === String(k.id); })[0];
    var isaretliVar = y && String(y.durum) === DURUM.VAR;
    return { id: c.id, tarih: c.tarih, baslangic: c.baslangic, bitis: c.bitis,
             baslik: c.baslik, aciklama: c.aciklama, gecti: c.gecti,
             durum: c.gecti ? yoklamaDurumu(c.id, k.id, yoklamalar, mazeretler) : null,
             mazeret: m ? { id: String(m.id), gerekce: m.gerekce, durum: String(m.durum), gonderim: String(m.gonderim) } : null,
             mazeretSon: c.mazeretSon, mazeretAcik: c.mazeretAcik,
             // Arayüz saatleri tarayıcının saat dilimine bu alanlardan çevirir
             basISO: c.basISO, bitISO: c.bitISO, mazeretSonISO: c.mazeretSonISO,
             mazeretVerilebilir: c.mazeretAcik && !m && !isaretliVar,
             geriCekilebilir: !!(m && String(m.durum) === MAZERET_DURUM.BEKLIYOR && c.mazeretAcik) };
  });

  return {
    takim: ayarOku('takim_adi'), ad: k.ad, rol: k.rol, rolAdi: ROL_ADI[k.rol],
    kullanici_adi: String(k.kayit.kullanici_adi || ''), eposta: String(k.kayit.eposta || ''),
    ist: istatistik(k.id, calismalar, yoklamalar, mazeretler),
    program: JSON.parse(ayarOku('program') || '[]'),
    tatiller: tatilleri(),
    takimSaatDilimi: tz(), sunucuZamani: isoUTC(simdi()),
    sezon: sezonListesi(), kategoriler: KATEGORI, bugun: tarihMetin(simdi()),
    tumCalismalar: liste,
    yaklasan: liste.filter(function (c) { return !c.gecti; })
      .sort(function (a, b) { return (a.tarih + a.baslangic).localeCompare(b.tarih + b.baslangic); }),
    gecmis: liste.filter(function (c) { return c.gecti; })
  };
}

function mazeretBildir(d) {
  var k = katilimciGerek(d.token);
  var gerekce = String(d.gerekce || '').trim();
  if (gerekce.length < 5) throw new Error('Mazeretini biraz daha açıklayıcı yaz (en az 5 karakter).');
  if (gerekce.length > 1000) throw new Error('Mazeret metni çok uzun (en fazla 1000 karakter).');

  var c0 = satirlar(TABS.CALISMA).filter(function (x) { return String(x.id) === String(d.calismaId); })[0];
  if (!c0) throw new Error('Çalışma bulunamadı.');
  var c = calismaDetay(c0);
  if (!c.mazeretAcik) throw new Error('Bu çalışma için mazeret bildirme süresi kapandı. Son tarih: ' + c.mazeretSon);

  var kilit = LockService.getScriptLock(); kilit.waitLock(20000);
  var mazeretId;
  try {
    if (satirlar(TABS.MAZERET).filter(function (m) {
      return String(m.calisma_id) === c.id && String(m.uye_id) === String(k.id);
    })[0]) throw new Error('Bu çalışma için zaten mazeret bildirmişsin.');
    mazeretId = yeniId('m');
    ekle(TABS.MAZERET, { id: mazeretId, calisma_id: c.id, uye_id: k.id, gerekce: gerekce,
      gonderim: zamanMetin(simdi()), durum: MAZERET_DURUM.BEKLIYOR, karar_zamani: '', karar_veren: '' });
  } finally { kilit.releaseLock(); }

  mazeretMailiGonder(mazeretId, k.ad, c, gerekce);
  log(k.ad, 'mazeret_bildir', c.tarih + (c.gecti ? '' : ' (ileri tarihli)'));
  return { mesaj: 'Mazeretin yetkililere iletildi. Onay bekliyor.' };
}

/** Karara bağlanmamış ve süresi geçmemiş mazeretini üye geri çekebilir. */
function mazeretGeriCek(d) {
  var k = katilimciGerek(d.token);
  var m = satirlar(TABS.MAZERET).filter(function (x) {
    return String(x.id) === String(d.mazeretId) && String(x.uye_id) === String(k.id);
  })[0];
  if (!m) throw new Error('Mazeret bulunamadı.');
  if (String(m.durum) !== MAZERET_DURUM.BEKLIYOR) throw new Error('Karara bağlanmış mazeret geri çekilemez.');
  var c0 = satirlar(TABS.CALISMA).filter(function (x) { return String(x.id) === String(m.calisma_id); })[0];
  if (c0 && !calismaDetay(c0).mazeretAcik) throw new Error('Süresi geçmiş mazeret geri çekilemez.');
  sil(TABS.MAZERET, m._satir);
  log(k.ad, 'mazeret_geri_cek', '');
  return { mesaj: 'Mazeretin geri çekildi. İstersen yeniden bildirebilirsin.' };
}

function uyeSifreDegistir(d) {
  var k = kimlik(d.token);
  var kayit = k.kayit, tablo = k.tablo;
  var eski = String(d.eskiSifre || ''), yeni = String(d.yeniSifre || '');
  if (sifreHash(eski, kayit.salt) !== String(kayit.sifre_hash)) throw new Error('Mevcut şifren hatalı.');
  var min = k.rol === ROL.UYE ? 4 : 6;
  if (yeni.length < min) throw new Error('Yeni şifre en az ' + min + ' karakter olmalı.');
  if (yeni === eski) throw new Error('Yeni şifre eskisiyle aynı olamaz.');
  var salt = Utilities.getUuid();
  guncelle(tablo, kayit._satir, { salt: salt, sifre_hash: sifreHash(yeni, salt) });
  log(k.ad, 'sifre_degisti', '');
  if (kayit.eposta) {
    try {
      MailApp.sendEmail({ to: kayit.eposta, subject: '[' + ayarOku('takim_adi') + '] Şifren değiştirildi',
        htmlBody: '<p>Merhaba ' + kacir(k.ad) + ',</p><p>Yoklama sistemindeki şifren az önce değiştirildi.</p>' +
          '<p style="color:#6b7280;font-size:13px">Bu işlemi sen yapmadıysan yöneticine haber ver.</p>' });
    } catch (e) {}
  }
  return { mesaj: 'Şifren değiştirildi. Bir sonraki girişte yeni şifreni kullan.' };
}

// ====================== 11) E-POSTA (MAZERET) ======================
function webAppUrl() { try { return ScriptApp.getService().getUrl(); } catch (e) { return ''; } }

function bildirimAlicilari() {
  var l = satirlar(TABS.YETKILILER)
    .filter(function (y) {
      return String(y.aktif) !== 'false' && String(y.eposta).indexOf('@') > 0 &&
             (String(y.rol) === ROL.ADMIN || String(y.rol) === ROL.YONETICI ||
              (String(y.rol) === ROL.KAPTAN && String(y.mazeret_yetkisi) === 'true'));
    })
    .map(function (y) { return String(y.eposta).trim(); });
  var t = [];
  l.forEach(function (e) { if (t.indexOf(e) < 0) t.push(e); });
  return t;
}

function mazeretMailiGonder(mazeretId, uyeAd, c, gerekce) {
  var alicilar = bildirimAlicilari();
  if (!alicilar.length) { log('sistem', 'mail_atlandi', 'alıcı yok'); return; }
  var base = webAppUrl();
  var onay = base + '?action=karar&id=' + encodeURIComponent(mazeretId) + '&k=onayla&t=' + encodeURIComponent(kararTokeni(mazeretId, 'onayla'));
  var red = base + '?action=karar&id=' + encodeURIComponent(mazeretId) + '&k=reddet&t=' + encodeURIComponent(kararTokeni(mazeretId, 'reddet'));

  var html = '<div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;color:#111">' +
    '<div style="background:#0f172a;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">' +
      '<div style="font-size:12px;opacity:.7;letter-spacing:.1em;text-transform:uppercase">' + kacir(ayarOku('takim_adi')) + '</div>' +
      '<div style="font-size:21px;font-weight:700;margin-top:4px">Yeni mazeret bildirimi</div></div>' +
    '<div style="border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px;padding:22px">' +
      '<table style="width:100%;border-collapse:collapse;font-size:15px">' +
        '<tr><td style="padding:6px 0;color:#6b7280;width:110px">Üye</td><td style="padding:6px 0;font-weight:600">' + kacir(uyeAd) + '</td></tr>' +
        '<tr><td style="padding:6px 0;color:#6b7280">Çalışma</td><td style="padding:6px 0">' + kacir(c.tarih + ' · ' + c.baslangic + '-' + c.bitis) +
          (c.gecti ? '' : ' <span style="background:#eff4ff;color:#1d4ed8;padding:2px 8px;border-radius:99px;font-size:12px">ileri tarihli</span>') + '</td></tr>' +
        '<tr><td style="padding:6px 0;color:#6b7280">Bildirim</td><td style="padding:6px 0">' + kacir(zamanMetin(simdi())) + '</td></tr>' +
      '</table>' +
      '<div style="margin:16px 0;padding:14px 16px;background:#f9fafb;border-left:3px solid #2563eb;border-radius:6px;font-size:15px;line-height:1.55">' +
        kacir(gerekce).replace(/\n/g, '<br>') + '</div>' +
      '<div style="margin-top:22px">' +
        '<a href="' + onay + '" style="display:inline-block;background:#16a34a;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;margin-right:8px">Onayla</a>' +
        '<a href="' + red + '" style="display:inline-block;background:#dc2626;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600">Reddet</a></div>' +
      '<p style="color:#6b7280;font-size:13px;margin-top:20px;line-height:1.5">Onaylarsan katılım <b>mazeretli</b> sayılır ve oranı düşürmez. Reddedersen <b>yok</b> olarak işlenir.</p>' +
    '</div></div>';

  try {
    MailApp.sendEmail({ to: alicilar.join(','),
      subject: '[' + ayarOku('takim_adi') + '] Mazeret: ' + uyeAd + ' — ' + c.tarih, htmlBody: html });
  } catch (e) { log('sistem', 'mail_hata', e.message); }
}

function kararSayfasi(p) {
  var sonuc, ok = false;
  try {
    if (kararTokeni(p.id, p.k) !== p.t) throw new Error('Bu bağlantı geçersiz.');
    var m = satirlar(TABS.MAZERET).filter(function (x) { return String(x.id) === String(p.id); })[0];
    if (!m) throw new Error('Mazeret kaydı bulunamadı.');
    if (String(m.durum) !== MAZERET_DURUM.BEKLIYOR) {
      sonuc = 'Bu mazeret daha önce <b>' + (String(m.durum) === MAZERET_DURUM.ONAYLANDI ? 'onaylanmış' : 'reddedilmiş') + '</b>.';
      ok = true;
    } else {
      var r = mazeretKararUygula(p.id, p.k, 'e-posta bağlantısı');
      sonuc = '<b>' + kacir(r.uyeAd) + '</b> adlı üyenin mazereti <b>' + (p.k === 'onayla' ? 'onaylandı' : 'reddedildi') + '</b>.';
      ok = true;
    }
  } catch (err) { sonuc = 'İşlem yapılamadı: ' + kacir(err.message || String(err)); }

  return HtmlService.createHtmlOutput(
    '<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Mazeret kararı</title></head>' +
    '<body style="font-family:system-ui,Segoe UI,Arial,sans-serif;background:#f3f4f6;margin:0;padding:40px 16px">' +
    '<div style="max-width:520px;margin:auto;background:#fff;border-radius:14px;padding:30px;box-shadow:0 4px 18px rgba(0,0,0,.08)">' +
    '<div style="width:46px;height:46px;border-radius:50%;background:' + (ok ? '#16a34a' : '#dc2626') +
      ';color:#fff;text-align:center;line-height:46px;font-size:24px;font-weight:700">' + (ok ? '&#10003;' : '!') + '</div>' +
    '<h2 style="margin:18px 0 10px;font-size:20px">' + (ok ? 'İşlem tamamlandı' : 'Bir sorun oluştu') + '</h2>' +
    '<p style="color:#374151;line-height:1.6;font-size:15px">' + sonuc + '</p>' +
    (ayarOku('site_adresi') ? '<p style="margin-top:22px"><a href="' + kacir(ayarOku('site_adresi')) +
      '" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:600">Panele git</a></p>' : '') +
    '</div></body></html>').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// ====================== 12) OTOMATİK TAKVİM ======================
function haftalikTakvimiDoldur() {
  var admin = satirlar(TABS.YETKILILER).filter(function (y) {
    return String(y.rol) === ROL.ADMIN && String(y.aktif) !== 'false';
  })[0];
  if (!admin) throw new Error('Aktif admin yok.');
  var bugun = simdi(), bitis = new Date(bugun.getTime() + 56 * 86400000);
  return programdanUret({ token: tokenUret({ rol: ROL.ADMIN, id: admin.id, ad: 'Otomatik takvim' }),
    baslangicTarih: tarihMetin(bugun), bitisTarih: tarihMetin(bitis) });
}
