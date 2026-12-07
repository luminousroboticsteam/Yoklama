/*************************************************************
 *  LUMINOUS ROBOTİK TAKIMI — YOKLAMA & MAZERET SİSTEMİ
 *  Google Apps Script arka ucu (backend)  —  sürüm 1.1
 *
 *  YETKİ KADEMELERİ
 *   • ADMIN     : Her şeyi yapar. YÖNETİCİLERİ SADECE ADMIN ATAR/SİLER.
 *                 Takım ayarlarını değiştirir. Ana e-posta adresinin sahibi.
 *   • YÖNETİCİ  : Üye ekler/siler, yoklama alır, çalışma ekler,
 *                 mazeretleri onaylar/reddeder. Yönetici atayamaz.
 *   • ÜYE       : Kendi katılım yüzdesini görür, takvimi görür,
 *                 süresi içinde mazeret bildirir.
 *
 *  Veriler Google Drive'daki bir Google Sheet dosyasında tutulur.
 *  KURULUM: Aşağıdaki SETUP bloğunu doldur, sonra "kurulumuYap"
 *  fonksiyonunu bir kez çalıştır. Detaylar README.md'de.
 *************************************************************/

// ====================== 1) KURULUM AYARLARI ======================
var SETUP = {
  TAKIM_ADI:     'Luminous Robotik Takımı',

  // ANA ADMIN (ana e-posta adresinin sahibi — yöneticileri bu hesap atar)
  ADMIN_AD:      'Doruk',
  ADMIN_SOYAD:   'Gökçe',
  ADMIN_EPOSTA:  'buraya@kendi-adresin.com',   // mazeret mailleri buraya gelir + giriş kullanıcı adı
  ADMIN_SIFRE:   'BuSifreyiDegistir123',       // admin giriş şifresi

  SAAT_DILIMI:   'Europe/Istanbul',
  MAZERET_PENCERE_SAAT: 2,                     // çalışma bittikten sonra kaç saat mazeret girilebilir
  SITE_ADRESI:   ''                            // örn: https://kullanici.github.io/luminous-yoklama
};

// Varsayılan haftalık program: 1=Pazartesi ... 7=Pazar
var VARSAYILAN_PROGRAM = [
  { gun: 1, baslangic: '16:30', bitis: '17:30', baslik: 'Takım Çalışması' },
  { gun: 5, baslangic: '16:30', bitis: '17:30', baslik: 'Takım Çalışması' }
];

// ====================== 2) SABİTLER ======================
var TABS = {
  AYARLAR:    'Ayarlar',
  YETKILILER: 'Yetkililer',
  UYELER:     'Uyeler',
  CALISMA:    'Calismalar',
  YOKLAMA:    'Yoklama',
  MAZERET:    'Mazeretler',
  LOG:        'Log'
};

var HEADERS = {
  Ayarlar:    ['anahtar', 'deger'],
  Yetkililer: ['id', 'ad', 'soyad', 'eposta', 'sifre_hash', 'salt', 'rol', 'aktif', 'olusturma', 'ekleyen'],
  Uyeler:     ['id', 'ad', 'soyad', 'eposta', 'sifre_hash', 'salt', 'aktif', 'olusturma', 'ekleyen'],
  Calismalar: ['id', 'tarih', 'baslangic', 'bitis', 'baslik', 'aciklama', 'olusturma'],
  Yoklama:    ['id', 'calisma_id', 'uye_id', 'durum', 'isaretleyen', 'guncelleme'],
  Mazeretler: ['id', 'calisma_id', 'uye_id', 'gerekce', 'gonderim', 'durum', 'karar_zamani', 'karar_veren'],
  Log:        ['zaman', 'aktor', 'islem', 'detay']
};

var ROL = { ADMIN: 'admin', YONETICI: 'yonetici', UYE: 'uye' };
var DURUM = { VAR: 'var', YOK: 'yok', MAZERETLI: 'mazeretli', BOS: 'bos' };
var MAZERET_DURUM = { BEKLIYOR: 'bekliyor', ONAYLANDI: 'onaylandi', REDDEDILDI: 'reddedildi' };

var TOKEN_OMRU_SAAT = 12;

// ====================== 3) KURULUM ======================
function kurulumuYap() {
  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty('SPREADSHEET_ID');
  var ss = null;
  if (ssId) { try { ss = SpreadsheetApp.openById(ssId); } catch (err) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create(SETUP.TAKIM_ADI + ' — Yoklama Veritabanı');
    props.setProperty('SPREADSHEET_ID', ss.getId());
  }
  ss.setSpreadsheetTimeZone(SETUP.SAAT_DILIMI);

  Object.keys(TABS).forEach(function (k) {
    var ad = TABS[k];
    var sh = ss.getSheetByName(ad) || ss.insertSheet(ad);
    var h = HEADERS[ad];
    sh.getRange(1, 1, 1, h.length).setValues([h])
      .setFontWeight('bold').setBackground('#0f172a').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  });
  ['Sheet1', 'Sayfa1'].forEach(function (n) {
    var s = ss.getSheetByName(n);
    if (s && ss.getSheets().length > 1) ss.deleteSheet(s);
  });

  if (!props.getProperty('TOKEN_SECRET')) {
    props.setProperty('TOKEN_SECRET', Utilities.getUuid() + Utilities.getUuid());
  }

  ayarYaz('takim_adi', SETUP.TAKIM_ADI);
  ayarYaz('saat_dilimi', SETUP.SAAT_DILIMI);
  ayarYaz('mazeret_pencere_saat', String(SETUP.MAZERET_PENCERE_SAAT));
  ayarYaz('site_adresi', SETUP.SITE_ADRESI);
  if (!ayarOku('program')) ayarYaz('program', JSON.stringify(VARSAYILAN_PROGRAM));

  // Ana admin hesabı
  var adminler = satirlar(TABS.YETKILILER).filter(function (y) { return String(y.rol) === ROL.ADMIN; });
  if (!adminler.length) {
    var salt = Utilities.getUuid();
    ekle(TABS.YETKILILER, {
      id: yeniId('a'), ad: SETUP.ADMIN_AD, soyad: SETUP.ADMIN_SOYAD,
      eposta: String(SETUP.ADMIN_EPOSTA).trim().toLowerCase(),
      sifre_hash: sifreHash(SETUP.ADMIN_SIFRE, salt), salt: salt,
      rol: ROL.ADMIN, aktif: 'true', olusturma: zamanMetin(simdi()), ekleyen: 'kurulum'
    });
  }

  log('sistem', 'kurulum', 'Kurulum tamamlandı');

  var mesaj = 'KURULUM TAMAM!\n\n' +
    'Veritabanı dosyası: ' + ss.getUrl() + '\n' +
    'Admin girişi: ' + SETUP.ADMIN_EPOSTA + '\n\n' +
    'Sıradaki adım: Dağıt (Deploy) > Yeni dağıtım > Web uygulaması\n' +
    '  - Yürüten: Ben (kendi hesabım)\n' +
    '  - Erişimi olan: Herkes\n' +
    'Çıkan /exec adresini sitenin assets/config.js dosyasına yapıştır.';
  Logger.log(mesaj);
  return mesaj;
}

/** Admin şifresini editörden sıfırlamak için (parametreyi kod içinde değiştirip çalıştır). */
function adminSifresiniSifirla() {
  var YENI_SIFRE = 'YeniSifreyiBuraya';
  var admin = satirlar(TABS.YETKILILER).filter(function (y) { return String(y.rol) === ROL.ADMIN; })[0];
  if (!admin) throw new Error('Admin hesabı yok. Önce kurulumuYap() çalıştır.');
  if (YENI_SIFRE.length < 6) throw new Error('Şifre en az 6 karakter olmalı.');
  var salt = Utilities.getUuid();
  guncelle(TABS.YETKILILER, admin._satir, { salt: salt, sifre_hash: sifreHash(YENI_SIFRE, salt) });
  return 'Admin şifresi güncellendi: ' + admin.eposta;
}

// ====================== 4) YARDIMCILAR ======================
function ss_() {
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Kurulum yapılmamış. Önce kurulumuYap() fonksiyonunu çalıştır.');
  return SpreadsheetApp.openById(id);
}
function sheet_(ad) {
  var sh = ss_().getSheetByName(ad);
  if (!sh) throw new Error('Sekme bulunamadı: ' + ad + '. kurulumuYap() çalıştır.');
  return sh;
}
function satirlar(ad) {
  var sh = sheet_(ad), son = sh.getLastRow();
  if (son < 2) return [];
  var h = HEADERS[ad];
  return sh.getRange(2, 1, son - 1, h.length).getValues().map(function (r, i) {
    var o = { _satir: i + 2 };
    h.forEach(function (key, j) { o[key] = r[j]; });
    return o;
  }).filter(function (o) { return String(o[HEADERS[ad][0]]).length > 0; });
}
function ekle(ad, obj) {
  var h = HEADERS[ad];
  sheet_(ad).appendRow(h.map(function (k) { return obj[k] !== undefined ? obj[k] : ''; }));
  return obj;
}
function guncelle(ad, satir, obj) {
  var sh = sheet_(ad), h = HEADERS[ad];
  h.forEach(function (k, j) { if (obj[k] !== undefined) sh.getRange(satir, j + 1).setValue(obj[k]); });
}
function sil(ad, satir) { sheet_(ad).deleteRow(satir); }

function ayarOku(anahtar) {
  var r = satirlar(TABS.AYARLAR).filter(function (x) { return x.anahtar === anahtar; })[0];
  return r ? String(r.deger) : '';
}
function ayarYaz(anahtar, deger) {
  var m = satirlar(TABS.AYARLAR).filter(function (x) { return x.anahtar === anahtar; })[0];
  if (m) guncelle(TABS.AYARLAR, m._satir, { deger: deger });
  else ekle(TABS.AYARLAR, { anahtar: anahtar, deger: deger });
}

function yeniId(onek) { return onek + '_' + new Date().getTime().toString(36) + Math.random().toString(36).slice(2, 7); }
function sifreHash(sifre, salt) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '::' + sifre, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
function tz() { return ayarOku('saat_dilimi') || SETUP.SAAT_DILIMI; }
function simdi() { return new Date(); }
function zamanMetin(d) { return Utilities.formatDate(d, tz(), 'yyyy-MM-dd HH:mm'); }
function tarihMetin(d) { return Utilities.formatDate(d, tz(), 'yyyy-MM-dd'); }
function gunduzTarih(v) {
  return Object.prototype.toString.call(v) === '[object Date]' ? tarihMetin(v) : String(v).slice(0, 10);
}
function saatMetin(v) {
  return Object.prototype.toString.call(v) === '[object Date]'
    ? Utilities.formatDate(v, tz(), 'HH:mm') : String(v).slice(0, 5);
}
function birlestir(tarih, saat) {
  var t = gunduzTarih(tarih), s = saatMetin(saat) || '00:00';
  return new Date(Utilities.formatDate(new Date(t + 'T12:00:00Z'), tz(), 'yyyy/MM/dd') + ' ' + s + ':00');
}
function log(aktor, islem, detay) {
  try { ekle(TABS.LOG, { zaman: zamanMetin(simdi()), aktor: aktor, islem: islem, detay: detay }); } catch (e) {}
}
function kacir(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ====================== 5) TOKEN & YETKİ ======================
function imzala(veri) {
  var secret = PropertiesService.getScriptProperties().getProperty('TOKEN_SECRET');
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(veri, secret)).replace(/=+$/, '');
}
function tokenUret(payload) {
  payload.exp = new Date().getTime() + TOKEN_OMRU_SAAT * 3600 * 1000;
  var govde = Utilities.base64EncodeWebSafe(JSON.stringify(payload)).replace(/=+$/, '');
  return govde + '.' + imzala(govde);
}
function tokenDogrula(token) {
  if (!token) throw new Error('Oturum bulunamadı. Lütfen tekrar giriş yap.');
  var p = String(token).split('.');
  if (p.length !== 2 || imzala(p[0]) !== p[1]) throw new Error('Geçersiz oturum.');
  var payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p[0])).getDataAsString());
  if (payload.exp < new Date().getTime()) throw new Error('Oturum süresi doldu. Tekrar giriş yap.');
  return payload;
}
/** Admin VEYA yönetici gerektiren işlemler */
function yetkiliGerek(token) {
  var p = tokenDogrula(token);
  if (p.rol !== ROL.ADMIN && p.rol !== ROL.YONETICI) throw new Error('Bu işlem için yetkin yok.');
  var kayit = satirlar(TABS.YETKILILER).filter(function (y) { return String(y.id) === String(p.id); })[0];
  if (!kayit || String(kayit.aktif) === 'false') throw new Error('Yetkili hesabın pasif durumda.');
  if (String(kayit.rol) !== p.rol) throw new Error('Yetkin değişti, lütfen tekrar giriş yap.');
  p._kayit = kayit;
  return p;
}
/** SADECE admin gerektiren işlemler (yönetici atama, takım ayarları) */
function adminGerek(token) {
  var p = yetkiliGerek(token);
  if (p.rol !== ROL.ADMIN) throw new Error('Bu işlemi sadece admin yapabilir.');
  return p;
}
function uyeGerek(token) {
  var p = tokenDogrula(token);
  if (p.rol !== ROL.UYE) throw new Error('Bu işlem üye hesabı gerektiriyor.');
  return p;
}
function kararTokeni(mazeretId, karar) { return imzala('karar|' + mazeretId + '|' + karar); }

// ====================== 6) HTTP GİRİŞ NOKTALARI ======================
function doPost(e) {
  var cevap;
  try {
    var istek = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    cevap = { ok: true, veri: yonlendir(istek.action, istek) };
  } catch (err) {
    cevap = { ok: false, hata: err.message || String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(cevap)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'karar') return kararSayfasi(p);
  if (p.action === 'ping') {
    return ContentService.createTextOutput(JSON.stringify({ ok: true, veri: { takim: ayarOku('takim_adi'), surum: '1.1' } }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return HtmlService.createHtmlOutput(
    '<div style="font-family:system-ui;padding:40px;max-width:560px;margin:auto">' +
    '<h2>' + kacir(ayarOku('takim_adi') || 'Yoklama Sistemi') + '</h2>' +
    '<p>Bu adres sitenin arka ucudur. Sisteme site adresinden giriş yap.</p>' +
    (ayarOku('site_adresi') ? '<p><a href="' + kacir(ayarOku('site_adresi')) + '">Siteye git &rarr;</a></p>' : '') +
    '</div>');
}

function yonlendir(action, d) {
  switch (action) {
    // Herkese açık
    case 'giris':                 return girisYap(d);
    case 'uyeListesi':            return acikUyeListesi();

    // Admin + Yönetici
    case 'yetkili.panel':         return yetkiliPanel(d);
    case 'yetkili.uyeEkle':       return uyeEkle(d);
    case 'yetkili.uyeGuncelle':   return uyeGuncelle(d);
    case 'yetkili.uyeSil':        return uyeSil(d);
    case 'yetkili.calismaEkle':   return calismaEkle(d);
    case 'yetkili.calismaSil':    return calismaSil(d);
    case 'yetkili.programUret':   return programdanUret(d);
    case 'yetkili.isaretle':      return isaretle(d);
    case 'yetkili.mazeretKarar':  return mazeretKarar(d);
    case 'yetkili.sifreDegistir': return kendiSifreDegistir(d);

    // SADECE Admin
    case 'admin.yoneticiEkle':     return yoneticiEkle(d);
    case 'admin.yoneticiGuncelle': return yoneticiGuncelle(d);
    case 'admin.yoneticiSil':      return yoneticiSil(d);
    case 'admin.ayarKaydet':       return ayarKaydet(d);

    // Üye
    case 'uye.panel':             return uyePanel(d);
    case 'uye.mazeretBildir':     return mazeretBildir(d);

    default: throw new Error('Bilinmeyen işlem: ' + action);
  }
}

// ====================== 7) GİRİŞ ======================
function girisYap(d) {
  var sifre = String(d.sifre || '');
  if (!sifre) throw new Error('Şifre girilmedi.');

  // Yetkili girişi: e-posta + şifre
  if (d.rol === 'yetkili') {
    var eposta = String(d.eposta || '').trim().toLowerCase();
    if (!eposta) throw new Error('E-posta adresi girilmedi.');
    var y = satirlar(TABS.YETKILILER).filter(function (x) {
      return String(x.eposta).trim().toLowerCase() === eposta;
    })[0];
    if (!y) { log(eposta, 'giris_hata', 'Yetkili bulunamadı'); throw new Error('E-posta veya şifre hatalı.'); }
    if (String(y.aktif) === 'false') throw new Error('Bu hesap pasif durumda.');
    if (sifreHash(sifre, y.salt) !== String(y.sifre_hash)) {
      log(eposta, 'giris_hata', 'Yetkili şifresi yanlış');
      throw new Error('E-posta veya şifre hatalı.');
    }
    var tamAd = y.ad + ' ' + y.soyad;
    log(tamAd, 'giris', String(y.rol) + ' giriş yaptı');
    return {
      token: tokenUret({ rol: String(y.rol), id: y.id, ad: tamAd }),
      rol: String(y.rol), ad: tamAd, takim: ayarOku('takim_adi')
    };
  }

  // Üye girişi: isim seçimi + kişiye özel şifre
  var uyeId = String(d.uyeId || '');
  var uye = satirlar(TABS.UYELER).filter(function (u) { return String(u.id) === uyeId; })[0];
  if (!uye) throw new Error('Üye bulunamadı.');
  if (String(uye.aktif) === 'false') throw new Error('Bu üye hesabı pasif durumda.');
  if (sifreHash(sifre, uye.salt) !== String(uye.sifre_hash)) {
    log(uyeId, 'giris_hata', 'Üye şifresi yanlış');
    throw new Error('Şifre hatalı.');
  }
  var ad = uye.ad + ' ' + uye.soyad;
  log(ad, 'giris', 'Üye giriş yaptı');
  return { token: tokenUret({ rol: ROL.UYE, id: uye.id, ad: ad }), rol: ROL.UYE, ad: ad, takim: ayarOku('takim_adi') };
}

/** Giriş ekranındaki isim listesi — şifre bilgisi içermez. */
function acikUyeListesi() {
  return {
    takim: ayarOku('takim_adi'),
    uyeler: satirlar(TABS.UYELER)
      .filter(function (u) { return String(u.aktif) !== 'false'; })
      .map(function (u) { return { id: u.id, ad: u.ad + ' ' + u.soyad }; })
      .sort(function (a, b) { return a.ad.localeCompare(b.ad, 'tr'); })
  };
}

// ====================== 8) HESAPLAMA ======================
function calismaDetay(c) {
  var bit = birlestir(c.tarih, c.bitis);
  var basla = birlestir(c.tarih, c.baslangic);
  var pencere = Number(ayarOku('mazeret_pencere_saat') || SETUP.MAZERET_PENCERE_SAAT);
  var sonTarih = new Date(bit.getTime() + pencere * 3600 * 1000);
  var n = simdi().getTime();
  return {
    id: String(c.id), tarih: gunduzTarih(c.tarih),
    baslangic: saatMetin(c.baslangic), bitis: saatMetin(c.bitis),
    baslik: c.baslik || 'Takım Çalışması', aciklama: c.aciklama || '',
    gecti: n > bit.getTime(), basladi: n >= basla.getTime(),
    mazeretSonTarih: zamanMetin(sonTarih), mazeretAcik: n <= sonTarih.getTime(),
    _satir: c._satir
  };
}

/**
 * Nihai durum kuralı:
 *  1. Yetkili "var" işaretlediyse  → VAR  (mazeret olsa bile bozulmaz)
 *  2. Onaylanmış mazeret varsa     → MAZERETLİ
 *  3. Yetkili "mazeretli" dediyse  → MAZERETLİ
 *  4. Diğer her durumda (işaretsiz / bekleyen / reddedilmiş) → YOK
 */
function yoklamaDurumu(calismaId, uyeId, yoklamalar, mazeretler) {
  var y = yoklamalar.filter(function (x) {
    return String(x.calisma_id) === String(calismaId) && String(x.uye_id) === String(uyeId);
  })[0];
  if (y && String(y.durum) === DURUM.VAR) return DURUM.VAR;
  var m = mazeretler.filter(function (x) {
    return String(x.calisma_id) === String(calismaId) && String(x.uye_id) === String(uyeId);
  })[0];
  if (m && String(m.durum) === MAZERET_DURUM.ONAYLANDI) return DURUM.MAZERETLI;
  if (y && String(y.durum) === DURUM.MAZERETLI) return DURUM.MAZERETLI;
  return DURUM.YOK;
}

function istatistik(uyeId, calismalar, yoklamalar, mazeretler) {
  var v = 0, yk = 0, mz = 0, toplam = 0;
  calismalar.forEach(function (c) {
    if (!c.gecti) return;
    toplam++;
    var dur = yoklamaDurumu(c.id, uyeId, yoklamalar, mazeretler);
    if (dur === DURUM.VAR) v++; else if (dur === DURUM.MAZERETLI) mz++; else yk++;
  });
  var gecerli = v + yk;
  return {
    toplam: toplam, var: v, yok: yk, mazeretli: mz,
    oran: gecerli > 0 ? Math.round((v / gecerli) * 1000) / 10 : null,
    genelOran: toplam > 0 ? Math.round((v / toplam) * 1000) / 10 : null
  };
}

// ====================== 9) YETKİLİ PANELİ ======================
function yetkiliPanel(d) {
  var p = yetkiliGerek(d.token);
  var uyeler = satirlar(TABS.UYELER);
  var calismalar = satirlar(TABS.CALISMA).map(calismaDetay)
    .sort(function (a, b) { return (b.tarih + b.baslangic).localeCompare(a.tarih + a.baslangic); });
  var yoklamalar = satirlar(TABS.YOKLAMA);
  var mazeretler = satirlar(TABS.MAZERET);

  var uyeKart = uyeler.map(function (u) {
    return {
      id: String(u.id), ad: u.ad, soyad: u.soyad, tamAd: u.ad + ' ' + u.soyad,
      eposta: u.eposta || '', aktif: String(u.aktif) !== 'false',
      ekleyen: u.ekleyen || '',
      ist: istatistik(u.id, calismalar, yoklamalar, mazeretler)
    };
  }).sort(function (a, b) { return a.tamAd.localeCompare(b.tamAd, 'tr'); });

  var secili = d.calismaId
    ? calismalar.filter(function (c) { return c.id === String(d.calismaId); })[0]
    : (calismalar.filter(function (c) { return c.gecti; })[0] || calismalar[0]);

  var tablo = [];
  if (secili) {
    tablo = uyeKart.filter(function (u) { return u.aktif; }).map(function (u) {
      var y = yoklamalar.filter(function (x) { return String(x.calisma_id) === secili.id && String(x.uye_id) === u.id; })[0];
      var m = mazeretler.filter(function (x) { return String(x.calisma_id) === secili.id && String(x.uye_id) === u.id; })[0];
      return {
        uyeId: u.id, tamAd: u.tamAd,
        isaret: y ? String(y.durum) : DURUM.BOS,
        nihai: yoklamaDurumu(secili.id, u.id, yoklamalar, mazeretler),
        mazeret: m ? { id: String(m.id), gerekce: m.gerekce, durum: String(m.durum), gonderim: String(m.gonderim) } : null
      };
    });
  }

  var bekleyen = mazeretler.filter(function (m) { return String(m.durum) === MAZERET_DURUM.BEKLIYOR; }).map(function (m) {
    var u = uyeler.filter(function (x) { return String(x.id) === String(m.uye_id); })[0];
    var c = calismalar.filter(function (x) { return x.id === String(m.calisma_id); })[0];
    return {
      id: String(m.id), uyeAd: u ? u.ad + ' ' + u.soyad : '(silinmiş üye)',
      calisma: c ? c.tarih + ' · ' + c.baslangic + '-' + c.bitis : '(silinmiş çalışma)',
      gerekce: m.gerekce, gonderim: String(m.gonderim)
    };
  }).sort(function (a, b) { return String(b.gonderim).localeCompare(String(a.gonderim)); });

  var gecmis = mazeretler.filter(function (m) { return String(m.durum) !== MAZERET_DURUM.BEKLIYOR; }).map(function (m) {
    var u = uyeler.filter(function (x) { return String(x.id) === String(m.uye_id); })[0];
    var c = calismalar.filter(function (x) { return x.id === String(m.calisma_id); })[0];
    return {
      id: String(m.id), uyeAd: u ? u.ad + ' ' + u.soyad : '-', calisma: c ? c.tarih : '-',
      gerekce: m.gerekce, durum: String(m.durum),
      karar: String(m.karar_zamani || ''), kararVeren: String(m.karar_veren || '')
    };
  }).sort(function (a, b) { return String(b.karar).localeCompare(String(a.karar)); }).slice(0, 50);

  var cevap = {
    takim: ayarOku('takim_adi'),
    benim: { ad: p.ad, rol: p.rol, eposta: String(p._kayit.eposta || '') },
    yetkiler: {
      yoneticiAtayabilir: p.rol === ROL.ADMIN,
      ayarDegistirebilir: p.rol === ROL.ADMIN,
      uyeYonetebilir: true,
      yoklamaAlabilir: true,
      mazeretKararVerebilir: true
    },
    uyeler: uyeKart, calismalar: calismalar, secili: secili || null, tablo: tablo,
    bekleyenMazeretler: bekleyen, gecmisMazeretler: gecmis,
    program: JSON.parse(ayarOku('program') || '[]'),
    pencereSaat: Number(ayarOku('mazeret_pencere_saat') || 2)
  };

  // Yönetici listesi ve takım ayarları yalnızca admine gönderilir
  if (p.rol === ROL.ADMIN) {
    cevap.yetkililer = satirlar(TABS.YETKILILER).map(function (y) {
      return {
        id: String(y.id), ad: y.ad, soyad: y.soyad, tamAd: y.ad + ' ' + y.soyad,
        eposta: String(y.eposta), rol: String(y.rol), aktif: String(y.aktif) !== 'false',
        olusturma: String(y.olusturma || ''), kendisi: String(y.id) === String(p.id)
      };
    }).sort(function (a, b) {
      if (a.rol !== b.rol) return a.rol === ROL.ADMIN ? -1 : 1;
      return a.tamAd.localeCompare(b.tamAd, 'tr');
    });
    cevap.ayarlar = {
      takim_adi: ayarOku('takim_adi'),
      mazeret_pencere_saat: Number(ayarOku('mazeret_pencere_saat') || 2),
      site_adresi: ayarOku('site_adresi'),
      program: JSON.parse(ayarOku('program') || '[]')
    };
  }
  return cevap;
}

// ---------- Yönetici yönetimi (SADECE ADMIN) ----------
function yoneticiEkle(d) {
  var p = adminGerek(d.token);
  var ad = String(d.ad || '').trim(), soyad = String(d.soyad || '').trim();
  var eposta = String(d.eposta || '').trim().toLowerCase();
  var sifre = String(d.sifre || '');
  var rol = d.rol === ROL.ADMIN ? ROL.ADMIN : ROL.YONETICI;

  if (!ad || !soyad) throw new Error('Ad ve soyad zorunlu.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(eposta)) throw new Error('Geçerli bir e-posta adresi gir.');
  if (sifre.length < 6) throw new Error('Yetkili şifresi en az 6 karakter olmalı.');
  if (satirlar(TABS.YETKILILER).filter(function (y) { return String(y.eposta).trim().toLowerCase() === eposta; })[0]) {
    throw new Error('Bu e-posta ile kayıtlı bir yetkili zaten var.');
  }

  var salt = Utilities.getUuid();
  ekle(TABS.YETKILILER, {
    id: yeniId(rol === ROL.ADMIN ? 'a' : 'y'), ad: ad, soyad: soyad, eposta: eposta,
    sifre_hash: sifreHash(sifre, salt), salt: salt, rol: rol, aktif: 'true',
    olusturma: zamanMetin(simdi()), ekleyen: p.ad
  });
  log(p.ad, 'yetkili_ekle', rol + ': ' + ad + ' ' + soyad + ' (' + eposta + ')');

  // Bilgilendirme maili
  try {
    MailApp.sendEmail({
      to: eposta,
      subject: '[' + ayarOku('takim_adi') + '] ' + (rol === ROL.ADMIN ? 'Admin' : 'Yönetici') + ' olarak atandın',
      htmlBody: '<p>Merhaba ' + kacir(ad) + ',</p>' +
        '<p><b>' + kacir(ayarOku('takim_adi')) + '</b> yoklama sisteminde <b>' +
        (rol === ROL.ADMIN ? 'admin' : 'yönetici') + '</b> olarak yetkilendirildin.</p>' +
        '<p>Giriş e-postası: <b>' + kacir(eposta) + '</b><br>Şifren ' + kacir(p.ad) + ' tarafından sana iletilecek.</p>' +
        (ayarOku('site_adresi') ? '<p><a href="' + kacir(ayarOku('site_adresi')) + '">Sisteme giriş yap</a></p>' : '') +
        '<p style="color:#6b7280;font-size:13px">İlk girişten sonra şifreni panelden değiştirmen önerilir.</p>'
    });
  } catch (e) { log('sistem', 'mail_hata', e.message); }

  return { mesaj: ad + ' ' + soyad + ' ' + (rol === ROL.ADMIN ? 'admin' : 'yönetici') + ' olarak eklendi.' };
}

function yoneticiGuncelle(d) {
  var p = adminGerek(d.token);
  var y = satirlar(TABS.YETKILILER).filter(function (x) { return String(x.id) === String(d.yetkiliId); })[0];
  if (!y) throw new Error('Yetkili bulunamadı.');

  var yeni = {};
  if (d.ad)    yeni.ad = String(d.ad).trim();
  if (d.soyad) yeni.soyad = String(d.soyad).trim();
  if (d.eposta) {
    var ep = String(d.eposta).trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ep)) throw new Error('Geçerli bir e-posta adresi gir.');
    var cakisma = satirlar(TABS.YETKILILER).filter(function (x) {
      return String(x.eposta).trim().toLowerCase() === ep && String(x.id) !== String(y.id);
    })[0];
    if (cakisma) throw new Error('Bu e-posta başka bir yetkilide kullanılıyor.');
    yeni.eposta = ep;
  }
  if (d.sifre) {
    if (String(d.sifre).length < 6) throw new Error('Şifre en az 6 karakter olmalı.');
    var salt = Utilities.getUuid();
    yeni.salt = salt;
    yeni.sifre_hash = sifreHash(String(d.sifre), salt);
  }
  if (d.rol !== undefined) {
    var yeniRol = d.rol === ROL.ADMIN ? ROL.ADMIN : ROL.YONETICI;
    if (String(y.rol) === ROL.ADMIN && yeniRol !== ROL.ADMIN) sonAdminKontrol(y.id);
    yeni.rol = yeniRol;
  }
  if (d.aktif !== undefined) {
    if (String(y.id) === String(p.id) && !d.aktif) throw new Error('Kendi hesabını pasife alamazsın.');
    if (String(y.rol) === ROL.ADMIN && !d.aktif) sonAdminKontrol(y.id);
    yeni.aktif = d.aktif ? 'true' : 'false';
  }
  guncelle(TABS.YETKILILER, y._satir, yeni);
  log(p.ad, 'yetkili_guncelle', y.ad + ' ' + y.soyad);
  return { mesaj: 'Yetkili güncellendi.' };
}

function yoneticiSil(d) {
  var p = adminGerek(d.token);
  var y = satirlar(TABS.YETKILILER).filter(function (x) { return String(x.id) === String(d.yetkiliId); })[0];
  if (!y) throw new Error('Yetkili bulunamadı.');
  if (String(y.id) === String(p.id)) throw new Error('Kendi hesabını silemezsin.');
  if (String(y.rol) === ROL.ADMIN) sonAdminKontrol(y.id);
  sil(TABS.YETKILILER, y._satir);
  log(p.ad, 'yetkili_sil', y.ad + ' ' + y.soyad + ' (' + y.rol + ')');
  return { mesaj: y.ad + ' ' + y.soyad + ' yetkili listesinden çıkarıldı.' };
}

function sonAdminKontrol(haricId) {
  var kalan = satirlar(TABS.YETKILILER).filter(function (x) {
    return String(x.rol) === ROL.ADMIN && String(x.aktif) !== 'false' && String(x.id) !== String(haricId);
  });
  if (!kalan.length) throw new Error('Sistemde en az bir aktif admin kalmalı. Önce başka bir admin ata.');
}

/** Her yetkili kendi şifresini değiştirebilir. */
function kendiSifreDegistir(d) {
  var p = yetkiliGerek(d.token);
  var y = p._kayit;
  if (sifreHash(String(d.eskiSifre || ''), y.salt) !== String(y.sifre_hash)) throw new Error('Mevcut şifre hatalı.');
  if (String(d.yeniSifre || '').length < 6) throw new Error('Yeni şifre en az 6 karakter olmalı.');
  var salt = Utilities.getUuid();
  guncelle(TABS.YETKILILER, y._satir, { salt: salt, sifre_hash: sifreHash(String(d.yeniSifre), salt) });
  log(p.ad, 'sifre_degisti', '');
  return { mesaj: 'Şifren değiştirildi.' };
}

// ---------- Üye yönetimi (ADMIN + YÖNETİCİ) ----------
function uyeEkle(d) {
  var p = yetkiliGerek(d.token);
  var ad = String(d.ad || '').trim(), soyad = String(d.soyad || '').trim(), sifre = String(d.sifre || '').trim();
  if (!ad || !soyad) throw new Error('Ad ve soyad zorunlu.');
  if (sifre.length < 4) throw new Error('Üye şifresi en az 4 karakter olmalı.');
  if (satirlar(TABS.UYELER).filter(function (u) {
    return (u.ad + ' ' + u.soyad).toLocaleLowerCase('tr') === (ad + ' ' + soyad).toLocaleLowerCase('tr');
  })[0]) throw new Error('Bu isimde bir üye zaten var.');

  var salt = Utilities.getUuid();
  var uye = {
    id: yeniId('u'), ad: ad, soyad: soyad, eposta: String(d.eposta || '').trim(),
    sifre_hash: sifreHash(sifre, salt), salt: salt, aktif: 'true',
    olusturma: zamanMetin(simdi()), ekleyen: p.ad
  };
  ekle(TABS.UYELER, uye);
  log(p.ad, 'uye_ekle', ad + ' ' + soyad);
  return { id: uye.id, mesaj: ad + ' ' + soyad + ' eklendi.' };
}

function uyeGuncelle(d) {
  var p = yetkiliGerek(d.token);
  var uye = satirlar(TABS.UYELER).filter(function (u) { return String(u.id) === String(d.uyeId); })[0];
  if (!uye) throw new Error('Üye bulunamadı.');
  var yeni = {};
  if (d.ad)    yeni.ad = String(d.ad).trim();
  if (d.soyad) yeni.soyad = String(d.soyad).trim();
  if (d.eposta !== undefined) yeni.eposta = String(d.eposta).trim();
  if (d.aktif !== undefined)  yeni.aktif = d.aktif ? 'true' : 'false';
  if (d.sifre) {
    if (String(d.sifre).length < 4) throw new Error('Şifre en az 4 karakter olmalı.');
    var salt = Utilities.getUuid();
    yeni.salt = salt;
    yeni.sifre_hash = sifreHash(String(d.sifre), salt);
  }
  guncelle(TABS.UYELER, uye._satir, yeni);
  log(p.ad, 'uye_guncelle', uye.ad + ' ' + uye.soyad);
  return { mesaj: 'Üye güncellendi.' };
}

function uyeSil(d) {
  var p = yetkiliGerek(d.token);
  var uye = satirlar(TABS.UYELER).filter(function (u) { return String(u.id) === String(d.uyeId); })[0];
  if (!uye) throw new Error('Üye bulunamadı.');
  satirlar(TABS.YOKLAMA).filter(function (y) { return String(y.uye_id) === String(d.uyeId); })
    .sort(function (a, b) { return b._satir - a._satir; }).forEach(function (y) { sil(TABS.YOKLAMA, y._satir); });
  satirlar(TABS.MAZERET).filter(function (m) { return String(m.uye_id) === String(d.uyeId); })
    .sort(function (a, b) { return b._satir - a._satir; }).forEach(function (m) { sil(TABS.MAZERET, m._satir); });
  sil(TABS.UYELER, uye._satir);
  log(p.ad, 'uye_sil', uye.ad + ' ' + uye.soyad);
  return { mesaj: uye.ad + ' ' + uye.soyad + ' silindi.' };
}

// ---------- Çalışma / takvim (ADMIN + YÖNETİCİ) ----------
function calismaEkle(d) {
  var p = yetkiliGerek(d.token);
  var tarih = String(d.tarih || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) throw new Error('Tarih YYYY-AA-GG biçiminde olmalı.');
  var bas = String(d.baslangic || '16:30').slice(0, 5), bit = String(d.bitis || '17:30').slice(0, 5);
  if (!/^\d{2}:\d{2}$/.test(bas) || !/^\d{2}:\d{2}$/.test(bit)) throw new Error('Saatler SS:DD biçiminde olmalı.');
  if (bit <= bas) throw new Error('Bitiş saati başlangıçtan sonra olmalı.');
  if (satirlar(TABS.CALISMA).filter(function (c) {
    return gunduzTarih(c.tarih) === tarih && saatMetin(c.baslangic) === bas;
  })[0]) throw new Error('Bu tarih ve saatte bir çalışma zaten var.');

  var c = {
    id: yeniId('c'), tarih: tarih, baslangic: bas, bitis: bit,
    baslik: String(d.baslik || 'Takım Çalışması').trim(),
    aciklama: String(d.aciklama || '').trim(), olusturma: zamanMetin(simdi())
  };
  ekle(TABS.CALISMA, c);
  log(p.ad, 'calisma_ekle', tarih + ' ' + bas);
  return { id: c.id, mesaj: 'Çalışma eklendi: ' + tarih + ' ' + bas + '-' + bit };
}

function calismaSil(d) {
  var p = yetkiliGerek(d.token);
  var c = satirlar(TABS.CALISMA).filter(function (x) { return String(x.id) === String(d.calismaId); })[0];
  if (!c) throw new Error('Çalışma bulunamadı.');
  satirlar(TABS.YOKLAMA).filter(function (y) { return String(y.calisma_id) === String(d.calismaId); })
    .sort(function (a, b) { return b._satir - a._satir; }).forEach(function (y) { sil(TABS.YOKLAMA, y._satir); });
  satirlar(TABS.MAZERET).filter(function (m) { return String(m.calisma_id) === String(d.calismaId); })
    .sort(function (a, b) { return b._satir - a._satir; }).forEach(function (m) { sil(TABS.MAZERET, m._satir); });
  sil(TABS.CALISMA, c._satir);
  log(p.ad, 'calisma_sil', gunduzTarih(c.tarih));
  return { mesaj: 'Çalışma silindi.' };
}

/** Haftalık programdan (Pzt/Cum 16:30 gibi) tarih aralığına çalışma üretir. */
function programdanUret(d) {
  var p = yetkiliGerek(d.token);
  var program = JSON.parse(ayarOku('program') || '[]');
  if (!program.length) throw new Error('Haftalık program tanımlı değil.');
  var bas = new Date(String(d.baslangicTarih) + 'T12:00:00Z');
  var bit = new Date(String(d.bitisTarih) + 'T12:00:00Z');
  if (isNaN(bas.getTime()) || isNaN(bit.getTime()) || bit < bas) throw new Error('Tarih aralığı geçersiz.');
  if ((bit - bas) / 86400000 > 400) throw new Error('Aralık en fazla 400 gün olabilir.');

  var mevcut = {};
  satirlar(TABS.CALISMA).forEach(function (c) { mevcut[gunduzTarih(c.tarih) + '|' + saatMetin(c.baslangic)] = true; });

  var sayac = 0, g = new Date(bas.getTime());
  while (g.getTime() <= bit.getTime()) {
    var isoGun = g.getUTCDay() === 0 ? 7 : g.getUTCDay();
    var t = Utilities.formatDate(g, 'UTC', 'yyyy-MM-dd');
    program.forEach(function (pr) {
      if (Number(pr.gun) !== isoGun) return;
      var anahtar = t + '|' + pr.baslangic;
      if (mevcut[anahtar]) return;
      ekle(TABS.CALISMA, {
        id: yeniId('c'), tarih: t, baslangic: pr.baslangic, bitis: pr.bitis,
        baslik: pr.baslik || 'Takım Çalışması', aciklama: '', olusturma: zamanMetin(simdi())
      });
      mevcut[anahtar] = true;
      sayac++;
    });
    g = new Date(g.getTime() + 86400000);
  }
  log(p.ad, 'program_uret', sayac + ' çalışma');
  return { mesaj: sayac + ' çalışma takvime eklendi.' };
}

// ---------- Yoklama (ADMIN + YÖNETİCİ) ----------
function isaretle(d) {
  var p = yetkiliGerek(d.token);
  var durum = String(d.durum);
  if ([DURUM.VAR, DURUM.YOK, DURUM.MAZERETLI, DURUM.BOS].indexOf(durum) < 0) throw new Error('Geçersiz durum.');
  var kilit = LockService.getScriptLock();
  kilit.waitLock(20000);
  try {
    var mevcut = satirlar(TABS.YOKLAMA).filter(function (y) {
      return String(y.calisma_id) === String(d.calismaId) && String(y.uye_id) === String(d.uyeId);
    })[0];
    if (durum === DURUM.BOS) {
      if (mevcut) sil(TABS.YOKLAMA, mevcut._satir);
    } else if (mevcut) {
      guncelle(TABS.YOKLAMA, mevcut._satir, { durum: durum, isaretleyen: p.ad, guncelleme: zamanMetin(simdi()) });
    } else {
      ekle(TABS.YOKLAMA, {
        id: yeniId('y'), calisma_id: String(d.calismaId), uye_id: String(d.uyeId),
        durum: durum, isaretleyen: p.ad, guncelleme: zamanMetin(simdi())
      });
    }
  } finally { kilit.releaseLock(); }
  return { mesaj: 'Kaydedildi.' };
}

// ---------- Mazeret kararı (ADMIN + YÖNETİCİ) ----------
function mazeretKarar(d) {
  var p = yetkiliGerek(d.token);
  return mazeretKararUygula(d.mazeretId, d.karar, p.ad);
}

function mazeretKararUygula(mazeretId, karar, kaynak) {
  if (['onayla', 'reddet'].indexOf(String(karar)) < 0) throw new Error('Geçersiz karar.');
  var m = satirlar(TABS.MAZERET).filter(function (x) { return String(x.id) === String(mazeretId); })[0];
  if (!m) throw new Error('Mazeret kaydı bulunamadı.');

  var yeniDurum = karar === 'onayla' ? MAZERET_DURUM.ONAYLANDI : MAZERET_DURUM.REDDEDILDI;
  guncelle(TABS.MAZERET, m._satir, { durum: yeniDurum, karar_zamani: zamanMetin(simdi()), karar_veren: kaynak });

  var uye = satirlar(TABS.UYELER).filter(function (u) { return String(u.id) === String(m.uye_id); })[0];
  var uyeAd = uye ? uye.ad + ' ' + uye.soyad : '(üye)';
  log(kaynak, 'mazeret_' + yeniDurum, uyeAd);

  if (uye && uye.eposta) {
    try {
      MailApp.sendEmail({
        to: uye.eposta,
        subject: '[' + ayarOku('takim_adi') + '] Mazeretin ' + (karar === 'onayla' ? 'onaylandı' : 'reddedildi'),
        htmlBody: '<p>Merhaba ' + kacir(uyeAd) + ',</p><p>Bildirdiğin mazeret <b>' +
          (karar === 'onayla' ? 'onaylandı' : 'reddedildi') + '</b>.</p>' +
          '<p style="color:#555">Gerekçen: ' + kacir(m.gerekce) + '</p>'
      });
    } catch (e) { log('sistem', 'mail_hata', e.message); }
  }
  return { mesaj: karar === 'onayla' ? 'Mazeret onaylandı.' : 'Mazeret reddedildi.', uyeAd: uyeAd, durum: yeniDurum };
}

// ---------- Takım ayarları (SADECE ADMIN) ----------
function ayarKaydet(d) {
  var p = adminGerek(d.token);
  if (d.takim_adi) ayarYaz('takim_adi', String(d.takim_adi).trim());
  if (d.site_adresi !== undefined) ayarYaz('site_adresi', String(d.site_adresi).trim());
  if (d.mazeret_pencere_saat !== undefined) {
    var s = Number(d.mazeret_pencere_saat);
    if (!(s >= 0 && s <= 168)) throw new Error('Mazeret penceresi 0-168 saat arasında olmalı.');
    ayarYaz('mazeret_pencere_saat', String(s));
  }
  if (d.program) {
    if (!Array.isArray(d.program)) throw new Error('Program listesi geçersiz.');
    d.program.forEach(function (pr) {
      if (!(Number(pr.gun) >= 1 && Number(pr.gun) <= 7)) throw new Error('Gün 1-7 arasında olmalı.');
      if (!/^\d{2}:\d{2}$/.test(pr.baslangic) || !/^\d{2}:\d{2}$/.test(pr.bitis)) throw new Error('Saat SS:DD biçiminde olmalı.');
    });
    ayarYaz('program', JSON.stringify(d.program));
  }
  log(p.ad, 'ayar_kaydet', '');
  return { mesaj: 'Ayarlar kaydedildi.' };
}

// ====================== 10) ÜYE PANELİ ======================
function uyePanel(d) {
  var p = uyeGerek(d.token);
  var calismalar = satirlar(TABS.CALISMA).map(calismaDetay)
    .sort(function (a, b) { return (b.tarih + b.baslangic).localeCompare(a.tarih + a.baslangic); });
  var yoklamalar = satirlar(TABS.YOKLAMA);
  var mazeretler = satirlar(TABS.MAZERET).filter(function (m) { return String(m.uye_id) === String(p.id); });

  var liste = calismalar.map(function (c) {
    var m = mazeretler.filter(function (x) { return String(x.calisma_id) === c.id; })[0];
    var y = yoklamalar.filter(function (x) { return String(x.calisma_id) === c.id && String(x.uye_id) === String(p.id); })[0];
    var isaretliVar = y && String(y.durum) === DURUM.VAR;
    return {
      id: c.id, tarih: c.tarih, baslangic: c.baslangic, bitis: c.bitis,
      baslik: c.baslik, aciklama: c.aciklama, gecti: c.gecti,
      durum: c.gecti ? yoklamaDurumu(c.id, p.id, yoklamalar, mazeretler) : null,
      mazeret: m ? { gerekce: m.gerekce, durum: String(m.durum), gonderim: String(m.gonderim) } : null,
      mazeretSonTarih: c.mazeretSonTarih,
      mazeretVerilebilir: c.mazeretAcik && !m && !isaretliVar
    };
  });

  return {
    takim: ayarOku('takim_adi'), ad: p.ad,
    ist: istatistik(p.id, calismalar, yoklamalar, mazeretler),
    program: JSON.parse(ayarOku('program') || '[]'),
    pencereSaat: Number(ayarOku('mazeret_pencere_saat') || 2),
    yaklasan: liste.filter(function (c) { return !c.gecti; })
      .sort(function (a, b) { return (a.tarih + a.baslangic).localeCompare(b.tarih + b.baslangic); }),
    gecmis: liste.filter(function (c) { return c.gecti; })
  };
}

function mazeretBildir(d) {
  var p = uyeGerek(d.token);
  var gerekce = String(d.gerekce || '').trim();
  if (gerekce.length < 5) throw new Error('Lütfen mazeretini biraz daha açıklayıcı yaz (en az 5 karakter).');
  if (gerekce.length > 1000) throw new Error('Mazeret metni çok uzun (en fazla 1000 karakter).');

  var c0 = satirlar(TABS.CALISMA).filter(function (x) { return String(x.id) === String(d.calismaId); })[0];
  if (!c0) throw new Error('Çalışma bulunamadı.');
  var c = calismaDetay(c0);
  if (!c.mazeretAcik) throw new Error('Bu çalışma için mazeret bildirme süresi kapandı. Son tarih: ' + c.mazeretSonTarih);

  var kilit = LockService.getScriptLock();
  kilit.waitLock(20000);
  var mazeretId;
  try {
    var mevcut = satirlar(TABS.MAZERET).filter(function (m) {
      return String(m.calisma_id) === c.id && String(m.uye_id) === String(p.id);
    })[0];
    if (mevcut) throw new Error('Bu çalışma için zaten mazeret bildirmişsin. Durum: ' + mevcut.durum);
    mazeretId = yeniId('m');
    ekle(TABS.MAZERET, {
      id: mazeretId, calisma_id: c.id, uye_id: p.id, gerekce: gerekce,
      gonderim: zamanMetin(simdi()), durum: MAZERET_DURUM.BEKLIYOR, karar_zamani: '', karar_veren: ''
    });
  } finally { kilit.releaseLock(); }

  mazeretMailiGonder(mazeretId, p.ad, c, gerekce);
  log(p.ad, 'mazeret_bildir', c.tarih);
  return { mesaj: 'Mazeretin yetkililere iletildi. Onay bekliyor.' };
}

// ====================== 11) E-POSTA ======================
function webAppUrl() {
  try { return ScriptApp.getService().getUrl(); } catch (e) { return ''; }
}

/** Mazeret maili: admin(ler) + e-postası kayıtlı yöneticilere gider. */
function bildirimAlicilari() {
  var liste = satirlar(TABS.YETKILILER)
    .filter(function (y) { return String(y.aktif) !== 'false' && String(y.eposta).indexOf('@') > 0; })
    .map(function (y) { return String(y.eposta).trim(); });
  var tekil = [];
  liste.forEach(function (e) { if (tekil.indexOf(e) < 0) tekil.push(e); });
  return tekil;
}

function mazeretMailiGonder(mazeretId, uyeAd, c, gerekce) {
  var alicilar = bildirimAlicilari();
  if (!alicilar.length) { log('sistem', 'mail_atlandi', 'Bildirim adresi yok'); return; }

  var base = webAppUrl();
  var onay = base + '?action=karar&id=' + encodeURIComponent(mazeretId) + '&k=onayla&t=' + encodeURIComponent(kararTokeni(mazeretId, 'onayla'));
  var red  = base + '?action=karar&id=' + encodeURIComponent(mazeretId) + '&k=reddet&t=' + encodeURIComponent(kararTokeni(mazeretId, 'reddet'));

  var html =
    '<div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;color:#111">' +
      '<div style="background:#0f172a;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">' +
        '<div style="font-size:12px;opacity:.7;letter-spacing:.1em;text-transform:uppercase">' + kacir(ayarOku('takim_adi')) + '</div>' +
        '<div style="font-size:21px;font-weight:700;margin-top:4px">Yeni mazeret bildirimi</div>' +
      '</div>' +
      '<div style="border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px;padding:22px">' +
        '<table style="width:100%;border-collapse:collapse;font-size:15px">' +
          '<tr><td style="padding:6px 0;color:#6b7280;width:110px">Üye</td><td style="padding:6px 0;font-weight:600">' + kacir(uyeAd) + '</td></tr>' +
          '<tr><td style="padding:6px 0;color:#6b7280">Çalışma</td><td style="padding:6px 0">' + kacir(c.tarih + ' · ' + c.baslangic + '-' + c.bitis) + '</td></tr>' +
          '<tr><td style="padding:6px 0;color:#6b7280">Bildirim</td><td style="padding:6px 0">' + kacir(zamanMetin(simdi())) + '</td></tr>' +
        '</table>' +
        '<div style="margin:16px 0;padding:14px 16px;background:#f9fafb;border-left:3px solid #2563eb;border-radius:6px;font-size:15px;line-height:1.55">' +
          kacir(gerekce).replace(/\n/g, '<br>') + '</div>' +
        '<div style="margin-top:22px">' +
          '<a href="' + onay + '" style="display:inline-block;background:#16a34a;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;margin-right:8px">Onayla</a>' +
          '<a href="' + red + '" style="display:inline-block;background:#dc2626;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600">Reddet</a>' +
        '</div>' +
        '<p style="color:#6b7280;font-size:13px;margin-top:20px;line-height:1.5">Onaylarsan üyenin katılımı <b>mazeretli</b> sayılır ve katılım oranını düşürmez. Reddedersen <b>yok</b> olarak işlenir.' +
        (ayarOku('site_adresi') ? ' Karar vermeyi panelden de yapabilirsin: <a href="' + kacir(ayarOku('site_adresi')) + '">yoklama paneli</a>.' : '') +
        '</p>' +
      '</div></div>';

  try {
    MailApp.sendEmail({
      to: alicilar.join(','),
      subject: '[' + ayarOku('takim_adi') + '] Mazeret: ' + uyeAd + ' — ' + c.tarih,
      htmlBody: html
    });
  } catch (e) { log('sistem', 'mail_hata', e.message); }
}

/** Maildeki Onayla / Reddet linkleri buraya düşer. */
function kararSayfasi(p) {
  var sonuc, basarili = false;
  try {
    if (kararTokeni(p.id, p.k) !== p.t) throw new Error('Bu bağlantı geçersiz veya değiştirilmiş.');
    var m = satirlar(TABS.MAZERET).filter(function (x) { return String(x.id) === String(p.id); })[0];
    if (!m) throw new Error('Mazeret kaydı bulunamadı.');
    if (String(m.durum) !== MAZERET_DURUM.BEKLIYOR) {
      sonuc = 'Bu mazeret daha önce <b>' +
        (String(m.durum) === MAZERET_DURUM.ONAYLANDI ? 'onaylanmış' : 'reddedilmiş') +
        '</b>. Yeni bir işlem yapılmadı.';
      basarili = true;
    } else {
      var r = mazeretKararUygula(p.id, p.k, 'e-posta bağlantısı');
      sonuc = '<b>' + kacir(r.uyeAd) + '</b> adlı üyenin mazereti <b>' +
        (p.k === 'onayla' ? 'onaylandı' : 'reddedildi') + '</b>.' +
        (p.k === 'onayla' ? ' Katılım kaydı <b>mazeretli</b> olarak işlendi.' : ' Katılım kaydı <b>yok</b> olarak işlendi.');
      basarili = true;
    }
  } catch (err) {
    sonuc = 'İşlem yapılamadı: ' + kacir(err.message || String(err));
  }

  var renk = basarili ? '#16a34a' : '#dc2626';
  return HtmlService.createHtmlOutput(
    '<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Mazeret kararı</title></head>' +
    '<body style="font-family:system-ui,Segoe UI,Arial,sans-serif;background:#f3f4f6;margin:0;padding:40px 16px">' +
    '<div style="max-width:520px;margin:auto;background:#fff;border-radius:14px;padding:30px;box-shadow:0 4px 18px rgba(0,0,0,.08)">' +
    '<div style="width:46px;height:46px;border-radius:50%;background:' + renk + ';color:#fff;text-align:center;line-height:46px;font-size:24px;font-weight:700">' +
    (basarili ? '&#10003;' : '!') + '</div>' +
    '<h2 style="margin:18px 0 10px;font-size:20px">' + (basarili ? 'İşlem tamamlandı' : 'Bir sorun oluştu') + '</h2>' +
    '<p style="color:#374151;line-height:1.6;font-size:15px">' + sonuc + '</p>' +
    (ayarOku('site_adresi') ? '<p style="margin-top:22px"><a href="' + kacir(ayarOku('site_adresi')) +
      '" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:600">Panele git</a></p>' : '') +
    '</div></body></html>').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// ====================== 12) OTOMATİK TAKVİM (opsiyonel tetikleyici) ======================
/** Haftalık tetikleyiciye bağlanırsa önümüzdeki 8 haftanın çalışmalarını otomatik üretir. */
function haftalikTakvimiDoldur() {
  var admin = satirlar(TABS.YETKILILER).filter(function (y) {
    return String(y.rol) === ROL.ADMIN && String(y.aktif) !== 'false';
  })[0];
  if (!admin) throw new Error('Aktif admin bulunamadı.');
  var bugun = simdi(), bitis = new Date(bugun.getTime() + 56 * 86400000);
  return programdanUret({
    token: tokenUret({ rol: ROL.ADMIN, id: admin.id, ad: 'Otomatik takvim' }),
    baslangicTarih: Utilities.formatDate(bugun, tz(), 'yyyy-MM-dd'),
    bitisTarih: Utilities.formatDate(bitis, tz(), 'yyyy-MM-dd')
  });
}
