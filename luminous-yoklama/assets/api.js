/* =========================================================
   API İSTEMCİSİ + ORTAK YARDIMCILAR
   ========================================================= */
(function () {
  'use strict';

  var CFG = window.LUMINOUS_CONFIG || {};
  var ANAHTAR = 'luminous_oturum';

  /* ---------- Oturum ---------- */
  var Oturum = {
    kaydet: function (o) {
      try { localStorage.setItem(ANAHTAR, JSON.stringify(o)); } catch (e) {}
    },
    oku: function () {
      try { return JSON.parse(localStorage.getItem(ANAHTAR) || 'null'); } catch (e) { return null; }
    },
    sil: function () { try { localStorage.removeItem(ANAHTAR); } catch (e) {} },
    cikis: function () { Oturum.sil(); location.href = 'index.html'; },
    /** Sayfa için gerekli rolleri doğrular, yoksa girişe atar. */
    gerek: function (roller) {
      var o = Oturum.oku();
      if (!o || !o.token || roller.indexOf(o.rol) < 0) { Oturum.sil(); location.href = 'index.html'; return null; }
      return o;
    }
  };

  /* ---------- İstek ---------- */
  function api(action, veri) {
    if (!CFG.API_URL) {
      return Promise.reject(new Error(
        'Sistem henüz bağlanmamış. assets/config.js dosyasındaki API_URL alanına ' +
        'Google Apps Script web uygulaması adresini yapıştırman gerekiyor.'
      ));
    }
    var govde = Object.assign({ action: action }, veri || {});
    var o = Oturum.oku();
    if (o && o.token && govde.token === undefined) govde.token = o.token;

    return fetch(CFG.API_URL, {
      method: 'POST',
      // Apps Script'te CORS ön-isteğini tetiklememek için text/plain kullanılır.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(govde),
      redirect: 'follow'
    }).then(function (r) {
      return r.text().then(function (t) {
        var j;
        try { j = JSON.parse(t); }
        catch (e) { throw new Error('Sunucudan beklenmeyen yanıt geldi. Dağıtım ayarlarında "Erişimi olan: Herkes" seçili mi?'); }
        if (!j.ok) throw new Error(j.hata || 'Bilinmeyen hata');
        return j.veri;
      });
    }).catch(function (err) {
      if (err instanceof TypeError) {
        throw new Error('Sunucuya ulaşılamadı. İnternet bağlantını ve config.js içindeki API adresini kontrol et.');
      }
      // Oturum düştüyse girişe gönder
      if (/Oturum|Yetkin değişti|pasif durumda/i.test(err.message)) {
        setTimeout(function () { Oturum.sil(); location.href = 'index.html'; }, 1800);
      }
      throw err;
    });
  }

  /* ---------- Arayüz yardımcıları ---------- */
  function el(id) { return document.getElementById(id); }

  function kacir(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var GUNLER = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
  var AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
               'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

  /** '2026-12-07' -> '7 Aralık 2026, Pazartesi' */
  function tarihYaz(iso, kisa) {
    var p = String(iso).slice(0, 10).split('-');
    if (p.length !== 3) return String(iso);
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    var gun = GUNLER[d.getUTCDay() === 0 ? 7 : d.getUTCDay()];
    if (kisa) return (+p[2]) + ' ' + AYLAR[+p[1] - 1].slice(0, 3) + ' · ' + gun.slice(0, 3);
    return (+p[2]) + ' ' + AYLAR[+p[1] - 1] + ' ' + p[0] + ', ' + gun;
  }

  function bugunIso() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  var DURUM_ETIKET = {
    var: { ad: 'Var', sinif: 'ok-var' },
    yok: { ad: 'Yok', sinif: 'ok-yok' },
    mazeretli: { ad: 'Mazeretli', sinif: 'ok-maz' },
    bos: { ad: 'İşaretsiz', sinif: 'ok-bos' }
  };

  /** Bildirim baloncuğu */
  function bildir(mesaj, tur) {
    var kap = el('bildirimler');
    if (!kap) { alert(mesaj); return; }
    var d = document.createElement('div');
    d.className = 'toast ' + (tur || 'bilgi');
    d.innerHTML = '<span>' + kacir(mesaj) + '</span>';
    kap.appendChild(d);
    setTimeout(function () { d.classList.add('git'); }, tur === 'hata' ? 6000 : 3600);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, tur === 'hata' ? 6500 : 4100);
  }

  /** Onay penceresi (Promise döner) */
  function onayla(baslik, metin, tehlike) {
    return new Promise(function (coz) {
      var ark = document.createElement('div');
      ark.className = 'modal-ark';
      ark.innerHTML =
        '<div class="modal" role="dialog" aria-modal="true">' +
          '<h3>' + kacir(baslik) + '</h3>' +
          '<p>' + kacir(metin) + '</p>' +
          '<div class="modal-dugmeler">' +
            '<button class="btn btn-sessiz" data-h="0">Vazgeç</button>' +
            '<button class="btn ' + (tehlike ? 'btn-tehlike' : 'btn-ana') + '" data-h="1">Evet, devam</button>' +
          '</div></div>';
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


  /** Katılım sayımlarını toplama göre yüzdeye çevirir; toplam her zaman 100 eder. */
  function yuzdeler(ist) {
    var t = ist.toplam || 0;
    if (!t) return { var: 0, maz: 0, yok: 0, bos: true };
    var y = {
      var: Math.round(ist.var / t * 1000) / 10,
      maz: Math.round(ist.mazeretli / t * 1000) / 10,
      yok: Math.round(ist.yok / t * 1000) / 10,
      bos: false
    };
    // Yuvarlama artığını en büyük dilime ekle ki toplam tam 100 olsun
    var fark = Math.round((100 - (y.var + y.maz + y.yok)) * 10) / 10;
    if (fark !== 0) {
      var k = (y.var >= y.maz && y.var >= y.yok) ? 'var' : (y.maz >= y.yok ? 'maz' : 'yok');
      y[k] = Math.round((y[k] + fark) * 10) / 10;
    }
    return y;
  }

  /** Yeşil (katıldı) / sarı (mazeretli) / kırmızı (mazeretsiz) yığılmış bar */
  function yiginCubuk(y, yukseklik) {
    if (y.bos) return '<div class="yigin" style="height:' + (yukseklik || 10) + 'px"></div>';
    return '<div class="yigin" style="height:' + (yukseklik || 10) + 'px">' +
      '<i class="p-var" style="width:' + y.var + '%" title="Katıldı: %' + y.var + '"></i>' +
      '<i class="p-maz" style="width:' + y.maz + '%" title="Mazeretli: %' + y.maz + '"></i>' +
      '<i class="p-yok" style="width:' + y.yok + '%" title="Mazeretsiz gelmedi: %' + y.yok + '"></i></div>';
  }

  /** Barın altındaki renk açıklaması */
  function yiginAciklama(ist, y) {
    return '<div class="yigin-aciklama">' +
      '<span><i class="nokta n-var"></i><b>%' + y.var + '</b> katıldın <small>(' + ist.var + ')</small></span>' +
      '<span><i class="nokta n-maz"></i><b>%' + y.maz + '</b> mazeretli <small>(' + ist.mazeretli + ')</small></span>' +
      '<span><i class="nokta n-yok"></i><b>%' + y.yok + '</b> mazeretsiz gelmedin <small>(' + ist.yok + ')</small></span>' +
      '</div>';
  }

  window.LX = {
    api: api, Oturum: Oturum, el: el, kacir: kacir,
    yuzdeler: yuzdeler, yiginCubuk: yiginCubuk, yiginAciklama: yiginAciklama,
    tarihYaz: tarihYaz, bugunIso: bugunIso, GUNLER: GUNLER,
    DURUM_ETIKET: DURUM_ETIKET, bildir: bildir, onayla: onayla,
    yukleniyor: yukleniyor, CFG: CFG
  };
})();
