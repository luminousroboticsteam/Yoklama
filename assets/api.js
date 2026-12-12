/* =========================================================
   API İSTEMCİSİ + ORTAK YARDIMCILAR  (sürüm 2.0)
   Saatler tarayıcının kendi saat dilimine göre gösterilir.
   ========================================================= */
(function () {
  'use strict';

  var CFG = window.LUMINOUS_CONFIG || {};
  var ANAHTAR = 'luminous_oturum';

  /* ---------- Oturum ---------- */
  var Oturum = {
    kaydet: function (o) { try { localStorage.setItem(ANAHTAR, JSON.stringify(o)); } catch (e) {} },
    oku: function () { try { return JSON.parse(localStorage.getItem(ANAHTAR) || 'null'); } catch (e) { return null; } },
    sil: function () { try { localStorage.removeItem(ANAHTAR); } catch (e) {} },
    cikis: function () { Oturum.sil(); location.href = 'index.html'; },
    gerek: function (roller) {
      var o = Oturum.oku();
      if (!o || !o.token || roller.indexOf(o.rol) < 0) { Oturum.sil(); location.href = 'index.html'; return null; }
      return o;
    },
    /** Role göre doğru panele yönlendirir. */
    panelAdresi: function (rol, yetkiler) {
      if (rol === 'uye') return 'uye.html';
      if (rol === 'kaptan' && yetkiler && yetkiler.kendiKatilimi) return 'panel.html';
      return 'panel.html';
    }
  };

  /* ---------- İstek ---------- */
  function api(action, veri) {
    if (!CFG.API_URL) {
      return Promise.reject(new Error(
        'Sistem henüz bağlanmamış. assets/config.js dosyasındaki API_URL alanını doldurman gerekiyor.'));
    }
    var govde = Object.assign({ action: action }, veri || {});
    var o = Oturum.oku();
    if (o && o.token && govde.token === undefined) govde.token = o.token;

    return fetch(CFG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(govde), redirect: 'follow'
    }).then(function (r) {
      return r.text().then(function (t) {
        var j;
        try { j = JSON.parse(t); }
        catch (e) { throw new Error('Sunucudan beklenmeyen yanıt geldi. Dağıtımda "Erişimi olan: Herkes" seçili mi?'); }
        if (!j.ok) throw new Error(j.hata || 'Bilinmeyen hata');
        return j.veri;
      });
    }).catch(function (err) {
      if (err instanceof TypeError) throw new Error('Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.');
      if (/Oturum|Yetkin değişti|pasif durumda|bulunamadı\.$/i.test(err.message)) {
        setTimeout(function () { Oturum.sil(); location.href = 'index.html'; }, 1800);
      }
      throw err;
    });
  }

  /* ---------- Genel ---------- */
  function el(id) { return document.getElementById(id); }
  function kacir(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var GUNLER = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
  var GUN_KISA = ['', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  var AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
               'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

  /* ---------- Yerel saat (tarayıcının saat dilimi) ---------- */
  function saatDilimi() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; }
  }
  function iki(n) { return (n < 10 ? '0' : '') + n; }

  /** ISO -> yerel 'YYYY-MM-DD' (takvim gruplaması için) */
  function yerelGun(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.getFullYear() + '-' + iki(d.getMonth() + 1) + '-' + iki(d.getDate());
  }
  /** ISO -> yerel 'SS:DD' */
  function yerelSaat(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return iki(d.getHours()) + ':' + iki(d.getMinutes());
  }
  /** ISO -> '7 Aralık 2026, Pazartesi'  (kisa: '7 Ara · Pzt') */
  function yerelTarih(iso, kisa) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    var g = d.getDay() === 0 ? 7 : d.getDay();
    if (kisa) return d.getDate() + ' ' + AYLAR[d.getMonth()].slice(0, 3) + ' · ' + GUN_KISA[g];
    return d.getDate() + ' ' + AYLAR[d.getMonth()] + ' ' + d.getFullYear() + ', ' + GUNLER[g];
  }
  /** ISO -> '7 Ara 2026, 19:30' */
  function yerelZaman(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.getDate() + ' ' + AYLAR[d.getMonth()].slice(0, 3) + ' ' + d.getFullYear() + ', ' +
      iki(d.getHours()) + ':' + iki(d.getMinutes());
  }
  /** Kalan süreyi insan diliyle: '3 gün 4 saat kaldı' / 'süre doldu' */
  function kalanSure(iso) {
    var fark = new Date(iso).getTime() - Date.now();
    if (isNaN(fark)) return '';
    if (fark <= 0) return 'süre doldu';
    var dk = Math.floor(fark / 60000), sa = Math.floor(dk / 60), gun = Math.floor(sa / 24);
    if (gun >= 1) return gun + ' gün ' + (sa % 24) + ' saat kaldı';
    if (sa >= 1) return sa + ' saat ' + (dk % 60) + ' dakika kaldı';
    return dk + ' dakika kaldı';
  }
  function bugunIso() {
    var d = new Date();
    return d.getFullYear() + '-' + iki(d.getMonth() + 1) + '-' + iki(d.getDate());
  }
  /** 'YYYY-MM-DD' + 'HH:MM' -> datetime-local değeri */
  function yerelInput(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return yerelGun(iso) + 'T' + yerelSaat(iso);
  }

  var DURUM_ETIKET = {
    var: { ad: 'Var', sinif: 'ok-var' },
    yok: { ad: 'Yok', sinif: 'ok-yok' },
    mazeretli: { ad: 'Mazeretli', sinif: 'ok-maz' },
    bos: { ad: 'İşaretsiz', sinif: 'ok-bos' }
  };
  var ROL_ADI = { admin: 'Admin', yonetici: 'Yönetici', kaptan: 'Kaptan', uye: 'Üye' };
  var ETK_KAT = {
    frc:      { ad: 'FRC',      sinif: 'ek-frc',      yoklama: false },
    vex:      { ad: 'VEX',      sinif: 'ek-vex',      yoklama: false },
    hibe:     { ad: 'Hibe',     sinif: 'ek-hibe',     yoklama: false },
    odul:     { ad: 'Ödül',     sinif: 'ek-odul',     yoklama: false },
    etkinlik: { ad: 'Etkinlik', sinif: 'ek-etkinlik', yoklama: true  },
    gorev:    { ad: 'Görev',    sinif: 'ek-gorev',    yoklama: true  },
    ozel:     { ad: 'Özel gün', sinif: 'ek-ozel',     yoklama: false }
  };
  var KAT_SIRA = ['frc', 'vex', 'hibe', 'odul', 'etkinlik', 'gorev', 'ozel'];
  function kat(k) { return ETK_KAT[k] || ETK_KAT.etkinlik; }
  /** 'YYYY-MM-DD' aralığındaki tüm günleri dizi olarak verir. */
  function gunAraligi(bas, bit) {
    var g = [], d = new Date(bas + 'T12:00:00'), son = new Date((bit || bas) + 'T12:00:00');
    var sayac = 0;
    while (d <= son && sayac < 400) {
      g.push(d.getFullYear() + '-' + iki(d.getMonth() + 1) + '-' + iki(d.getDate()));
      d.setDate(d.getDate() + 1); sayac++;
    }
    return g;
  }
  /** Etkinlik tarih aralığını okunur metne çevirir: '19 – 23 Şubat 2027' / '31 Mart – 4 Nisan 2027' */
  function etkinlikTarih(e) {
    if (!e.bitis || e.bitis === e.baslangic) return yerelTarih(e.baslangic + 'T12:00:00');
    var a = e.baslangic.split('-'), b = e.bitis.split('-');
    var aG = +a[2], aA = +a[1] - 1, aY = a[0], bG = +b[2], bA = +b[1] - 1, bY = b[0];
    if (aY === bY && aA === bA) return aG + ' – ' + bG + ' ' + AYLAR[bA] + ' ' + bY;
    if (aY === bY) return aG + ' ' + AYLAR[aA] + ' – ' + bG + ' ' + AYLAR[bA] + ' ' + bY;
    return aG + ' ' + AYLAR[aA] + ' ' + aY + ' – ' + bG + ' ' + AYLAR[bA] + ' ' + bY;
  }
  var ROL_SINIF = { admin: 'rol-admin', yonetici: 'rol-yonetici', kaptan: 'rol-kaptan', uye: 'rol-uye' };

  /* ---------- Katılım yüzdeleri ---------- */
  function yuzdeler(ist) {
    var t = ist.toplam || 0;
    if (!t) return { var: 0, maz: 0, yok: 0, bos: true };
    var y = { var: Math.round(ist.var / t * 1000) / 10, maz: Math.round(ist.mazeretli / t * 1000) / 10,
              yok: Math.round(ist.yok / t * 1000) / 10, bos: false };
    var fark = Math.round((100 - (y.var + y.maz + y.yok)) * 10) / 10;
    if (fark !== 0) {
      var k = (y.var >= y.maz && y.var >= y.yok) ? 'var' : (y.maz >= y.yok ? 'maz' : 'yok');
      y[k] = Math.round((y[k] + fark) * 10) / 10;
    }
    return y;
  }
  function yiginCubuk(y, h) {
    if (y.bos) return '<div class="yigin" style="height:' + (h || 10) + 'px"></div>';
    return '<div class="yigin" style="height:' + (h || 10) + 'px">' +
      '<i class="p-var" style="width:' + y.var + '%" title="Katıldı: %' + y.var + '"></i>' +
      '<i class="p-maz" style="width:' + y.maz + '%" title="Mazeretli: %' + y.maz + '"></i>' +
      '<i class="p-yok" style="width:' + y.yok + '%" title="Mazeretsiz: %' + y.yok + '"></i></div>';
  }
  function yiginAciklama(ist, y) {
    return '<div class="yigin-aciklama">' +
      '<span><i class="nokta n-var"></i><b>%' + y.var + '</b> katıldın <small>(' + ist.var + ')</small></span>' +
      '<span><i class="nokta n-maz"></i><b>%' + y.maz + '</b> mazeretli <small>(' + ist.mazeretli + ')</small></span>' +
      '<span><i class="nokta n-yok"></i><b>%' + y.yok + '</b> mazeretsiz gelmedin <small>(' + ist.yok + ')</small></span></div>';
  }

  /* =========================================================
     AYLIK TAKVİM  — telefon takvimi gibi ay ızgarası
     calismalar: [{id, basISO, bitISO, baslik, durum?, mazeret?, gecti}]
     ========================================================= */
  function Takvim(kap, calismalar, secenekler) {
    var o = secenekler || {};
    var bugun = new Date();
    var yil = o.yil !== undefined ? o.yil : bugun.getFullYear();
    var ay = o.ay !== undefined ? o.ay : bugun.getMonth();

    function gunler() {
      var h = {};
      calismalar.forEach(function (c) {
        var g = yerelGun(c.basISO || c.tarih);
        (h[g] = h[g] || []).push(c);
      });
      Object.keys(h).forEach(function (g) {
        h[g].sort(function (a, b) { return String(a.basISO).localeCompare(String(b.basISO)); });
      });
      return h;
    }
    /** Tatil aralıklarını gün -> ad haritasına açar. */
    function tatilGunleri() {
      var h = {};
      (o.tatiller || []).forEach(function (t) {
        if (!t.bas) return;
        gunAraligi(t.bas, t.bit || t.bas).forEach(function (g) { h[g] = t.ad || 'Tatil'; });
      });
      return h;
    }
    /** Etkinlikler tüm gün sayılır; çok günlüler her güne yayılır. */
    function etkinlikGunleri() {
      var h = {};
      (o.etkinlikler || []).filter(function (e) {
        return !o.suzgec || o.suzgec(e);
      }).forEach(function (e) {
        gunAraligi(e.baslangic, e.bitis).forEach(function (g, i, dizi) {
          (h[g] = h[g] || []).push({ e: e, ilk: i === 0, son: i === dizi.length - 1, cok: dizi.length > 1 });
        });
      });
      return h;
    }

    function ciz() {
      var harita = gunler(), etkHarita = etkinlikGunleri(), tatHarita = tatilGunleri();
      var ilk = new Date(yil, ay, 1);
      var kayma = (ilk.getDay() === 0 ? 7 : ilk.getDay()) - 1;   // Pazartesi = 0
      var gunSayisi = new Date(yil, ay + 1, 0).getDate();
      var bugunG = yerelGun(new Date().toISOString());

      var h = '<div class="takvim">' +
        '<div class="takvim-ust">' +
          '<button type="button" class="btn btn-k" data-ay="-1" aria-label="Önceki ay">&lsaquo;</button>' +
          '<b>' + AYLAR[ay] + ' ' + yil + '</b>' +
          '<button type="button" class="btn btn-k" data-ay="1" aria-label="Sonraki ay">&rsaquo;</button>' +
          '<button type="button" class="btn btn-k" data-bugun="1">Bugün</button>' +
        '</div><div class="takvim-izgara">';

      for (var g = 1; g <= 7; g++) h += '<div class="takvim-gun-adi">' + GUN_KISA[g] + '</div>';
      for (var b = 0; b < kayma; b++) h += '<div class="takvim-hucre disi"></div>';

      for (var d = 1; d <= gunSayisi; d++) {
        var anahtar = yil + '-' + iki(ay + 1) + '-' + iki(d);
        var liste = harita[anahtar] || [];
        var etkListe = etkHarita[anahtar] || [];
        var tatil = tatHarita[anahtar] || '';
        h += '<div class="takvim-hucre' + (anahtar === bugunG ? ' bugun' : '') +
             (tatil ? ' tatil' : '') +
             (liste.length || etkListe.length ? ' dolu' : '') + '" data-gun="' + anahtar + '"' +
             (tatil ? ' title="' + kacir(tatil) + '"' : '') + '>' +
             '<span class="gun-no">' + d + '</span>';
        etkListe.slice(0, 2).forEach(function (x) {
          var kt = kat(x.e.kategori);
          h += '<div class="takvim-etkinlik etk ' + kt.sinif + (x.cok ? ' cok-gun' : '') +
            (x.cok && !x.ilk ? ' devam' : '') + '" title="' + kacir(x.e.baslik) + '">' +
            (x.e.kilometre ? '<span class="te-yildiz">\u2605</span> ' : '') +
            kacir(x.cok && !x.ilk ? '…' + x.e.baslik : x.e.baslik) + '</div>';
        });
        liste.slice(0, 3).forEach(function (c) {
          h += '<div class="takvim-etkinlik ' + (o.sinif ? o.sinif(c) : '') + '" title="' +
            kacir(yerelSaat(c.basISO) + '–' + yerelSaat(c.bitISO) + ' ' + (c.baslik || '')) + '">' +
            '<span class="te-saat">' + kacir(yerelSaat(c.basISO)) + '</span> ' +
            kacir(c.baslik || 'Çalışma') + '</div>';
        });
        var fazla = Math.max(0, liste.length - 3) + Math.max(0, etkListe.length - 2);
        if (fazla) h += '<div class="takvim-fazla">+' + fazla + ' daha</div>';
        h += '</div>';
      }
      h += '</div></div><div class="takvim-detay" id="' + kap.id + '-detay"></div>';
      kap.innerHTML = h;

      kap.querySelectorAll('[data-ay]').forEach(function (b) {
        b.onclick = function () {
          ay += Number(b.dataset.ay);
          if (ay < 0) { ay = 11; yil--; } else if (ay > 11) { ay = 0; yil++; }
          ciz();
        };
      });
      kap.querySelector('[data-bugun]').onclick = function () {
        var n = new Date(); yil = n.getFullYear(); ay = n.getMonth(); ciz();
        setTimeout(function () { gunSec(yerelGun(new Date().toISOString())); }, 0);
      };
      kap.querySelectorAll('.takvim-hucre[data-gun]').forEach(function (h2) {
        h2.onclick = function () { gunSec(h2.dataset.gun); };
      });

      function gunSec(gun) {
        kap.querySelectorAll('.takvim-hucre').forEach(function (x) { x.classList.toggle('secili', x.dataset.gun === gun); });
        var det = el(kap.id + '-detay');
        var liste2 = (harita[gun] || []);
        var etk2 = (etkHarita[gun] || []).map(function (x) { return x.e; });
        if (!liste2.length && !etk2.length) {
          det.innerHTML = '<div class="takvim-detay-bos">' + kacir(yerelTarih(gun + 'T12:00:00')) + ' — kayıt yok</div>';
          return;
        }
        det.innerHTML = '<div class="takvim-detay-baslik">' + kacir(yerelTarih(gun + 'T12:00:00')) + '</div>' +
          etk2.map(function (e) { return o.etkinlikDetay ? o.etkinlikDetay(e) : etkinlikDetayVarsayilan(e); }).join('') +
          liste2.map(function (c) { return o.detay ? o.detay(c) : varsayilanDetay(c); }).join('');
        if (o.detaySonrasi) o.detaySonrasi(det, liste2, etk2);
      }
      if (o.otomatikSec !== false) {
        var hedef = (harita[bugunG] || etkHarita[bugunG]) ? bugunG : null;
        if (hedef) gunSec(hedef);
      }
    }

    function etkinlikDetayVarsayilan(e) {
      var kt = kat(e.kategori);
      return '<div class="takvim-detay-sat etkinlik-sat">' +
        '<span class="nisan ' + kt.sinif + '">' + kacir(kt.ad) + '</span>' +
        '<span>' + (e.kilometre ? '\u2605 ' : '') + kacir(e.baslik) +
          (e.saat ? ' · ' + kacir(e.saat) : '') + '</span>' +
        (e.aciklama ? '<div style="flex:1 1 100%;font-size:12.5px;color:var(--soluk)">' + kacir(e.aciklama) + '</div>' : '') +
        '</div>';
    }

    function varsayilanDetay(c) {
      return '<div class="takvim-detay-sat">' +
        '<b>' + kacir(yerelSaat(c.basISO) + ' – ' + yerelSaat(c.bitISO)) + '</b>' +
        '<span>' + kacir(c.baslik || 'Takım Çalışması') + (c.aciklama ? ' · ' + kacir(c.aciklama) : '') + '</span></div>';
    }

    ciz();
    return { ciz: ciz };
  }

  /**
   * Kategori süzgeci şeritleri. Hangi takvimlerin görüneceğini seçtirir.
   * Dönen nesnenin .acik(e) metodu bir kaydın gösterilip gösterilmeyeceğini söyler.
   */
  function KatSuzgec(kap, degisti) {
    var kapali = {};
    function ciz() {
      if (!kap) return;
      kap.innerHTML = KAT_SIRA.map(function (k) {
        var t = ETK_KAT[k];
        return '<button type="button" class="kat-chip ' + t.sinif +
          (kapali[k] ? ' kapali' : '') + '" data-kat="' + k + '">' +
          '<i class="nokta"></i>' + kacir(t.ad) + '</button>';
      }).join('');
      Array.prototype.forEach.call(kap.querySelectorAll('[data-kat]'), function (b) {
        b.onclick = function () {
          var k = b.getAttribute('data-kat');
          kapali[k] = !kapali[k];
          ciz();
          if (degisti) degisti();
        };
      });
    }
    ciz();
    return { ciz: ciz, acik: function (e) { return !kapali[e && e.kategori]; } };
  }

  /* ---------- Bildirim / modal / yükleniyor ---------- */
  function bildir(mesaj, tur) {
    var kap = el('bildirimler');
    if (!kap) { alert(mesaj); return; }
    var d = document.createElement('div');
    d.className = 'toast ' + (tur || 'bilgi');
    d.innerHTML = '<span>' + kacir(mesaj) + '</span>';
    kap.appendChild(d);
    var sure = tur === 'hata' ? 6000 : 3600;
    setTimeout(function () { d.classList.add('git'); }, sure);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, sure + 500);
  }

  function onayla(baslik, metin, tehlike) {
    return new Promise(function (coz) {
      var ark = document.createElement('div');
      ark.className = 'modal-ark';
      ark.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><h3>' + kacir(baslik) + '</h3>' +
        '<p>' + kacir(metin) + '</p><div class="modal-dugmeler">' +
        '<button class="btn btn-sessiz" data-h="0">Vazgeç</button>' +
        '<button class="btn ' + (tehlike ? 'btn-tehlike' : 'btn-ana') + '" data-h="1">Evet, devam</button></div></div>';
      document.body.appendChild(ark);
      ark.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-h]');
        if (b) { document.body.removeChild(ark); coz(b.dataset.h === '1'); }
        else if (ev.target === ark) { document.body.removeChild(ark); coz(false); }
      });
    });
  }

  function yukleniyor(goster, metin) {
    var e = el('yukleniyor');
    if (!e) return;
    e.hidden = !goster;
    if (metin) { var m = e.querySelector('span'); if (m) m.textContent = metin; }
  }

  window.LX = {
    api: api, Oturum: Oturum, el: el, kacir: kacir,
    GUNLER: GUNLER, GUN_KISA: GUN_KISA, AYLAR: AYLAR,
    saatDilimi: saatDilimi, yerelGun: yerelGun, yerelSaat: yerelSaat,
    yerelTarih: yerelTarih, yerelZaman: yerelZaman, yerelInput: yerelInput,
    kalanSure: kalanSure, bugunIso: bugunIso,
    DURUM_ETIKET: DURUM_ETIKET, ROL_ADI: ROL_ADI, ROL_SINIF: ROL_SINIF,
    ETK_KAT: ETK_KAT, KAT_SIRA: KAT_SIRA, kat: kat,
    gunAraligi: gunAraligi, etkinlikTarih: etkinlikTarih,
    yuzdeler: yuzdeler, yiginCubuk: yiginCubuk, yiginAciklama: yiginAciklama,
    Takvim: Takvim, KatSuzgec: KatSuzgec, bildir: bildir, onayla: onayla, yukleniyor: yukleniyor, CFG: CFG
  };
})();
