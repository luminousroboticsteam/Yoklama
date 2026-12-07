/* =========================================================
   YÖNETİM PANELİ (admin + yönetici)
   ========================================================= */
(function () {
  'use strict';
  var el = LX.el, api = LX.api, kacir = LX.kacir, bildir = LX.bildir;
  var oturum = LX.Oturum.gerek(['admin', 'yonetici']);
  if (!oturum) return;

  var D = null;             // panel verisi
  var seciliCalisma = null; // yoklama alınan çalışma id
  var program = [];

  /* ---------- Sekmeler ---------- */
  el('sekmeler').addEventListener('click', function (ev) {
    var b = ev.target.closest('.sekme');
    if (!b) return;
    document.querySelectorAll('.sekme').forEach(function (x) { x.classList.toggle('aktif', x === b); });
    document.querySelectorAll('.bolum').forEach(function (s) { s.classList.toggle('aktif', s.id === 'b-' + b.dataset.b); });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  el('btnCikis').onclick = function () {
    LX.onayla('Çıkış yap', 'Oturumu kapatmak istiyor musun?').then(function (e) { if (e) LX.Oturum.cikis(); });
  };
  el('btnYenile').onclick = function () { yukle(); };

  /* ---------- Veri yükleme ---------- */
  function yukle(calismaId) {
    LX.yukleniyor(true);
    return api('yetkili.panel', { calismaId: calismaId || seciliCalisma || '' })
      .then(function (d) {
        D = d;
        program = (d.ayarlar && d.ayarlar.program) || d.program || [];
        seciliCalisma = d.secili ? d.secili.id : null;
        ciz();
      })
      .catch(function (e) { bildir(e.message, 'hata'); })
      .then(function () { LX.yukleniyor(false); });
  }

  function ciz() {
    el('takimAdi').textContent = D.takim || 'Luminous Robotik';
    document.title = 'Yönetim Paneli · ' + (D.takim || 'Luminous');
    el('kAd').textContent = D.benim.ad;
    var r = el('kRol');
    r.textContent = D.benim.rol === 'admin' ? 'Admin' : 'Yönetici';
    r.className = 'rol-nisan ' + (D.benim.rol === 'admin' ? 'rol-admin' : 'rol-yonetici');

    el('sekYoneticiler').hidden = !D.yetkiler.yoneticiAtayabilir;
    el('kartTakimAyar').hidden = !D.yetkiler.ayarDegistirebilir;

    var n = D.bekleyenMazeretler.length, s = el('sayacMazeret');
    s.hidden = n === 0; s.textContent = n;

    cizCalismaSecim();
    cizYoklama();
    cizMazeretler();
    cizUyeler();
    cizTakvim();
    if (D.yetkiler.yoneticiAtayabilir) cizYetkililer();
    if (D.yetkiler.ayarDegistirebilir) cizAyarlar();
    cizProgramOzet();
  }

  /* ================= YOKLAMA ================= */
  function cizCalismaSecim() {
    var s = el('yoklamaCalisma');
    if (!D.calismalar.length) {
      s.innerHTML = '<option value="">Henüz çalışma eklenmemiş</option>';
      el('calismaBilgi').innerHTML = '';
      return;
    }
    s.innerHTML = D.calismalar.map(function (c) {
      var ek = c.gecti ? '' : '  · (henüz olmadı)';
      return '<option value="' + kacir(c.id) + '"' + (c.id === seciliCalisma ? ' selected' : '') + '>' +
        kacir(LX.tarihYaz(c.tarih) + ' · ' + c.baslangic + '-' + c.bitis + ek) + '</option>';
    }).join('');
    s.onchange = function () { yukle(s.value); };

    var c = D.secili;
    el('calismaBilgi').innerHTML = c ? (
      '<div style="padding-top:22px">' +
        '<b>' + kacir(c.baslik) + '</b>' +
        (c.aciklama ? '<div style="color:var(--soluk);font-size:13px">' + kacir(c.aciklama) + '</div>' : '') +
        '<div style="color:var(--soluk);font-size:12.5px;margin-top:5px">' +
          (c.gecti ? 'Bu çalışma tamamlandı.' : 'Bu çalışma henüz gerçekleşmedi; katılım oranına katılmaz.') +
          ' Mazeret son tarihi: <b>' + kacir(c.mazeretSonTarih) + '</b>' +
          (c.mazeretAcik ? ' <span class="nisan ok-bekliyor">pencere açık</span>' : ' <span class="nisan ok-bos">kapandı</span>') +
        '</div></div>'
    ) : '';
  }

  function cizYoklama() {
    var hedef = el('yoklamaTablo');
    if (!D.secili) {
      hedef.innerHTML = bosDurum('📅', 'Yoklama almak için önce Takvim sekmesinden bir çalışma ekle.');
      el('yoklamaOzet').innerHTML = '';
      return;
    }
    var t = D.tablo;
    if (!t.length) {
      hedef.innerHTML = bosDurum('👥', 'Aktif üye yok. Üyeler sekmesinden üye ekle.');
      el('yoklamaOzet').innerHTML = '';
      return;
    }

    var sayim = { var: 0, yok: 0, mazeretli: 0 };
    t.forEach(function (x) { sayim[x.nihai] = (sayim[x.nihai] || 0) + 1; });
    var katilim = (sayim.var + sayim.yok) > 0 ? Math.round(sayim.var / (sayim.var + sayim.yok) * 100) : 0;

    el('yoklamaOzet').innerHTML =
      ist('Katılım', katilim + '%', sayim.var + ' / ' + (sayim.var + sayim.yok) + ' üye', true) +
      ist('Var', sayim.var, 'geldi') +
      ist('Yok', sayim.yok, 'gelmedi') +
      ist('Mazeretli', sayim.mazeretli, 'onaylı mazeret') +
      ist('Toplam üye', t.length, 'aktif');

    hedef.innerHTML =
      '<div class="tablo-sar"><table><thead><tr>' +
        '<th>Üye</th><th class="ortala">İşaretle</th><th class="ortala">Nihai durum</th><th>Mazeret</th>' +
      '</tr></thead><tbody>' +
      t.map(function (u) {
        return '<tr data-uye="' + kacir(u.uyeId) + '">' +
          '<td class="ad-hucre">' + kacir(u.tamAd) + '</td>' +
          '<td class="ortala"><div class="secici">' +
            sec('var', 'Var', u.isaret) + sec('yok', 'Yok', u.isaret) + sec('mazeretli', 'Mazeretli', u.isaret) +
          '</div>' + (u.isaret !== 'bos' ? '<div style="margin-top:5px"><button class="btn btn-sessiz btn-k" data-temizle="1">temizle</button></div>' : '') + '</td>' +
          '<td class="ortala"><span class="nisan ' + LX.DURUM_ETIKET[u.nihai].sinif + '">' + LX.DURUM_ETIKET[u.nihai].ad + '</span></td>' +
          '<td>' + mazeretHucre(u.mazeret) + '</td>' +
        '</tr>';
      }).join('') + '</tbody></table></div>';

    hedef.querySelectorAll('tr[data-uye]').forEach(function (tr) {
      tr.addEventListener('click', function (ev) {
        var b = ev.target.closest('button');
        if (!b) return;
        if (b.dataset.temizle) return isaretle(tr.dataset.uye, 'bos');
        if (b.dataset.durum) return isaretle(tr.dataset.uye, b.dataset.durum);
        if (b.dataset.karar) return karar(b.dataset.mid, b.dataset.karar);
      });
    });
  }

  function sec(deger, ad, mevcut) {
    var sinifAd = { var: 'sec-var', yok: 'sec-yok', mazeretli: 'sec-maz' }[deger];
    return '<button type="button" data-durum="' + deger + '" class="' + sinifAd +
      (mevcut === deger ? ' secili' : '') + '">' + ad + '</button>';
  }

  function mazeretHucre(m) {
    if (!m) return '<span style="color:var(--soluk);font-size:13px">—</span>';
    var nisan = { bekliyor: 'ok-bekliyor', onaylandi: 'ok-var', reddedildi: 'ok-yok' }[m.durum];
    var ad = { bekliyor: 'Onay bekliyor', onaylandi: 'Onaylandı', reddedildi: 'Reddedildi' }[m.durum];
    var h = '<span class="nisan ' + nisan + '">' + ad + '</span>' +
      '<div style="font-size:13px;color:#475467;margin-top:5px;max-width:330px">' + kacir(m.gerekce) + '</div>';
    if (m.durum === 'bekliyor') {
      h += '<div style="margin-top:7px;display:flex;gap:6px">' +
        '<button class="btn btn-basari btn-k" data-karar="onayla" data-mid="' + kacir(m.id) + '">Onayla</button>' +
        '<button class="btn btn-tehlike btn-k" data-karar="reddet" data-mid="' + kacir(m.id) + '">Reddet</button></div>';
    }
    return h;
  }

  function isaretle(uyeId, durum) {
    LX.yukleniyor(true, 'Kaydediliyor…');
    api('yetkili.isaretle', { calismaId: seciliCalisma, uyeId: uyeId, durum: durum })
      .then(function () { return yukle(seciliCalisma); })
      .catch(function (e) { LX.yukleniyor(false); bildir(e.message, 'hata'); });
  }

  function karar(mid, k) {
    LX.yukleniyor(true, 'İşleniyor…');
    api('yetkili.mazeretKarar', { mazeretId: mid, karar: k })
      .then(function (r) { bildir(r.mesaj, 'iyi'); return yukle(seciliCalisma); })
      .catch(function (e) { LX.yukleniyor(false); bildir(e.message, 'hata'); });
  }

  /* ================= MAZERETLER ================= */
  function cizMazeretler() {
    var b = el('bekleyenListe');
    b.innerHTML = D.bekleyenMazeretler.length
      ? D.bekleyenMazeretler.map(function (m) {
          return '<div class="mazeret-kart bekliyor">' +
            '<div class="mazeret-ust"><b>' + kacir(m.uyeAd) + '</b>' +
              '<span class="nisan ok-bekliyor">Onay bekliyor</span>' +
              '<span style="color:var(--soluk);font-size:13px">' + kacir(m.calisma) + '</span>' +
              '<span class="ne-zaman">' + kacir(m.gonderim) + '</span></div>' +
            '<div class="mazeret-metin">' + kacir(m.gerekce) + '</div>' +
            '<div class="mazeret-islem">' +
              '<button class="btn btn-basari" data-karar="onayla" data-mid="' + kacir(m.id) + '">Mazereti onayla</button>' +
              '<button class="btn btn-tehlike" data-karar="reddet" data-mid="' + kacir(m.id) + '">Reddet</button>' +
            '</div></div>';
        }).join('')
      : bosDurum('✅', 'Bekleyen mazeret yok. Yeni mazeret geldiğinde burada ve e-postanda görünür.');

    b.querySelectorAll('button[data-karar]').forEach(function (btn) {
      btn.onclick = function () { karar(btn.dataset.mid, btn.dataset.karar); };
    });

    el('gecmisListe').innerHTML = D.gecmisMazeretler.length
      ? '<div class="tablo-sar"><table><thead><tr><th>Üye</th><th>Çalışma</th><th>Gerekçe</th><th>Sonuç</th><th>Karar</th></tr></thead><tbody>' +
        D.gecmisMazeretler.map(function (m) {
          return '<tr><td class="ad-hucre">' + kacir(m.uyeAd) + '</td>' +
            '<td style="white-space:nowrap">' + kacir(LX.tarihYaz(m.calisma, true)) + '</td>' +
            '<td style="max-width:320px">' + kacir(m.gerekce) + '</td>' +
            '<td><span class="nisan ' + (m.durum === 'onaylandi' ? 'ok-var' : 'ok-yok') + '">' +
              (m.durum === 'onaylandi' ? 'Onaylandı' : 'Reddedildi') + '</span></td>' +
            '<td style="font-size:12.5px;color:var(--soluk);white-space:nowrap">' +
              kacir(m.karar) + (m.kararVeren ? '<br>' + kacir(m.kararVeren) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : bosDurum('🗂️', 'Henüz karara bağlanmış mazeret yok.');
  }

  /* ================= ÜYELER ================= */
  function cizUyeler() {
    el('uyeTablo').innerHTML = D.uyeler.length
      ? '<div class="tablo-sar"><table><thead><tr>' +
          '<th>Üye</th><th class="ortala">Katılım dağılımı<div style="font-weight:500;text-transform:none;letter-spacing:0;font-size:10.5px;margin-top:2px">' +
          '<span style="color:#15803d">katıldı</span> · <span style="color:#b45309">mazeretli</span> · <span style="color:#b91c1c">mazeretsiz</span></div></th>' +
          '<th class="ortala">Var</th><th class="ortala">Yok</th>' +
          '<th class="ortala">Mazeretli</th><th>E-posta</th><th class="sag">İşlem</th>' +
        '</tr></thead><tbody>' +
        D.uyeler.map(function (u) {
          var y = LX.yuzdeler(u.ist);
          return '<tr data-id="' + kacir(u.id) + '">' +
            '<td class="ad-hucre">' + kacir(u.tamAd) +
              (u.aktif ? '' : ' <span class="nisan ok-pasif">pasif</span>') +
              (u.ekleyen ? '<div style="font-size:11.5px;color:var(--soluk);font-weight:400">ekleyen: ' + kacir(u.ekleyen) + '</div>' : '') + '</td>' +
            '<td class="ortala" style="min-width:178px">' +
              '<div style="display:flex;justify-content:center;gap:9px;font-size:13px;font-weight:650;font-variant-numeric:tabular-nums">' +
                '<span style="color:#15803d">%' + y.var + '</span>' +
                '<span style="color:#b45309">%' + y.maz + '</span>' +
                '<span style="color:#b91c1c">%' + y.yok + '</span></div>' +
              LX.yiginCubuk(y) +
              '<div style="font-size:11.5px;color:var(--soluk);margin-top:4px">' + u.ist.toplam + ' çalışma</div></td>' +
            '<td class="ortala"><span class="nisan ok-var">' + u.ist.var + '</span></td>' +
            '<td class="ortala"><span class="nisan ok-yok">' + u.ist.yok + '</span></td>' +
            '<td class="ortala"><span class="nisan ok-maz">' + u.ist.mazeretli + '</span></td>' +
            '<td style="font-size:13px;color:var(--soluk)">' + (kacir(u.eposta) || '—') + '</td>' +
            '<td class="sag" style="white-space:nowrap">' +
              '<button class="btn btn-k" data-i="sifre">Şifre</button> ' +
              '<button class="btn btn-k" data-i="aktif">' + (u.aktif ? 'Pasifleştir' : 'Aktifleştir') + '</button> ' +
              '<button class="btn btn-k btn-tehlike" data-i="sil">Sil</button></td></tr>';
        }).join('') + '</tbody></table></div>'
      : bosDurum('👥', 'Henüz üye yok. Yukarıdaki formdan ilk üyeyi ekle.');

    el('uyeTablo').querySelectorAll('tr[data-id]').forEach(function (tr) {
      var u = D.uyeler.filter(function (x) { return x.id === tr.dataset.id; })[0];
      tr.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-i]');
        if (!b || !u) return;
        if (b.dataset.i === 'sifre') {
          var yeni = prompt('“' + u.tamAd + '” için yeni şifre (en az 4 karakter):');
          if (!yeni) return;
          islem('yetkili.uyeGuncelle', { uyeId: u.id, sifre: yeni });
        } else if (b.dataset.i === 'aktif') {
          islem('yetkili.uyeGuncelle', { uyeId: u.id, aktif: !u.aktif });
        } else {
          LX.onayla('Üyeyi sil', u.tamAd + ' silinecek. Tüm yoklama ve mazeret kayıtları da silinir. Bu işlem geri alınamaz.', true)
            .then(function (e) { if (e) islem('yetkili.uyeSil', { uyeId: u.id }); });
        }
      });
    });
  }

  el('formUyeEkle').onsubmit = function (ev) {
    ev.preventDefault();
    var b = el('ueBtn'); b.disabled = true;
    api('yetkili.uyeEkle', {
      ad: el('ueAd').value, soyad: el('ueSoyad').value,
      sifre: el('ueSifre').value, eposta: el('ueEposta').value
    }).then(function (r) {
      bildir(r.mesaj, 'iyi');
      ['ueAd', 'ueSoyad', 'ueSifre', 'ueEposta'].forEach(function (i) { el(i).value = ''; });
      el('ueAd').focus();
      return yukle();
    }).catch(function (e) { bildir(e.message, 'hata'); })
      .then(function () { b.disabled = false; });
  };

  /* ================= TAKVİM ================= */
  function cizTakvim() {
    el('calismaListe').innerHTML = D.calismalar.length
      ? '<div class="liste-kart">' + D.calismalar.map(function (c) {
          return '<div class="calisma-sat" data-id="' + kacir(c.id) + '">' +
            '<div class="tarih"><b>' + kacir(LX.tarihYaz(c.tarih)) + '</b><span>' + kacir(c.baslik) +
              (c.aciklama ? ' · ' + kacir(c.aciklama) : '') + '</span></div>' +
            '<div class="saat">' + kacir(c.baslangic + ' – ' + c.bitis) + '</div>' +
            '<div class="sagda">' +
              '<span class="nisan ' + (c.gecti ? 'ok-bos' : 'ok-bekliyor') + '">' + (c.gecti ? 'tamamlandı' : 'yaklaşan') + '</span>' +
              (c.mazeretAcik ? '<span class="nisan ok-maz">mazeret açık</span>' : '') +
              '<button class="btn btn-k" data-i="yoklama">Yoklama al</button>' +
              '<button class="btn btn-k btn-tehlike" data-i="sil">Sil</button>' +
            '</div></div>';
        }).join('') + '</div>'
      : bosDurum('📅', 'Takvim boş. Tek çalışma ekle veya programdan otomatik üret.');

    el('calismaListe').querySelectorAll('.calisma-sat').forEach(function (sat) {
      var c = D.calismalar.filter(function (x) { return x.id === sat.dataset.id; })[0];
      sat.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-i]');
        if (!b || !c) return;
        if (b.dataset.i === 'yoklama') {
          seciliCalisma = c.id;
          document.querySelector('.sekme[data-b="yoklama"]').click();
          yukle(c.id);
        } else {
          LX.onayla('Çalışmayı sil', LX.tarihYaz(c.tarih) + ' çalışması ve ona ait tüm yoklama/mazeret kayıtları silinecek.', true)
            .then(function (e) { if (e) islem('yetkili.calismaSil', { calismaId: c.id }); });
        }
      });
    });
  }

  el('formCalismaEkle').onsubmit = function (ev) {
    ev.preventDefault();
    var b = el('ceBtn'); b.disabled = true;
    api('yetkili.calismaEkle', {
      tarih: el('ceTarih').value, baslangic: el('ceBas').value, bitis: el('ceBit').value,
      baslik: el('ceBaslik').value, aciklama: el('ceAciklama').value
    }).then(function (r) {
      bildir(r.mesaj, 'iyi');
      el('ceBaslik').value = ''; el('ceAciklama').value = '';
      return yukle();
    }).catch(function (e) { bildir(e.message, 'hata'); })
      .then(function () { b.disabled = false; });
  };

  el('formUret').onsubmit = function (ev) {
    ev.preventDefault();
    var b = el('urBtn'); b.disabled = true; LX.yukleniyor(true, 'Takvim oluşturuluyor…');
    api('yetkili.programUret', { baslangicTarih: el('urBas').value, bitisTarih: el('urBit').value })
      .then(function (r) { bildir(r.mesaj, 'iyi'); return yukle(); })
      .catch(function (e) { LX.yukleniyor(false); bildir(e.message, 'hata'); })
      .then(function () { b.disabled = false; });
  };

  function cizProgramOzet() {
    el('programOzetKutu').innerHTML = program.length
      ? program.map(function (p) {
          return '<span class="program-pul">' + kacir(LX.GUNLER[p.gun] + ' · ' + p.baslangic + '–' + p.bitis) + '</span>';
        }).join('')
      : '<span style="color:var(--soluk);font-size:13px">Program tanımlı değil.</span>';
  }

  /* ================= YETKİLİLER (sadece admin) ================= */
  function cizYetkililer() {
    el('yetkiliTablo').innerHTML =
      '<div class="tablo-sar"><table><thead><tr>' +
        '<th>Yetkili</th><th>E-posta</th><th class="ortala">Kademe</th><th class="ortala">Durum</th><th class="sag">İşlem</th>' +
      '</tr></thead><tbody>' +
      D.yetkililer.map(function (y) {
        return '<tr data-id="' + kacir(y.id) + '">' +
          '<td class="ad-hucre">' + kacir(y.tamAd) + (y.kendisi ? ' <span class="nisan ok-bekliyor">sen</span>' : '') +
            (y.olusturma ? '<div style="font-size:11.5px;color:var(--soluk);font-weight:400">' + kacir(y.olusturma) + '</div>' : '') + '</td>' +
          '<td style="font-size:13px">' + kacir(y.eposta) + '</td>' +
          '<td class="ortala"><span class="rol-nisan ' + (y.rol === 'admin' ? 'rol-admin' : 'rol-yonetici') + '">' +
            (y.rol === 'admin' ? 'Admin' : 'Yönetici') + '</span></td>' +
          '<td class="ortala"><span class="nisan ' + (y.aktif ? 'ok-var' : 'ok-pasif') + '">' + (y.aktif ? 'aktif' : 'pasif') + '</span></td>' +
          '<td class="sag" style="white-space:nowrap">' +
            '<button class="btn btn-k" data-i="sifre">Şifre</button> ' +
            (y.kendisi ? '' :
              '<button class="btn btn-k" data-i="rol">' + (y.rol === 'admin' ? 'Yönetici yap' : 'Admin yap') + '</button> ' +
              '<button class="btn btn-k" data-i="aktif">' + (y.aktif ? 'Pasifleştir' : 'Aktifleştir') + '</button> ' +
              '<button class="btn btn-k btn-tehlike" data-i="sil">Çıkar</button>') +
          '</td></tr>';
      }).join('') + '</tbody></table></div>';

    el('yetkiliTablo').querySelectorAll('tr[data-id]').forEach(function (tr) {
      var y = D.yetkililer.filter(function (x) { return x.id === tr.dataset.id; })[0];
      tr.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-i]');
        if (!b || !y) return;
        if (b.dataset.i === 'sifre') {
          var yeni = prompt('“' + y.tamAd + '” için yeni şifre (en az 6 karakter):');
          if (!yeni) return;
          islem('admin.yoneticiGuncelle', { yetkiliId: y.id, sifre: yeni });
        } else if (b.dataset.i === 'rol') {
          var hedef = y.rol === 'admin' ? 'yonetici' : 'admin';
          LX.onayla('Yetki kademesini değiştir',
            y.tamAd + ' artık ' + (hedef === 'admin' ? 'ADMIN olacak ve yönetici atayabilecek.' : 'YÖNETİCİ olacak; yönetici atama yetkisi kalkacak.'))
            .then(function (e) { if (e) islem('admin.yoneticiGuncelle', { yetkiliId: y.id, rol: hedef }); });
        } else if (b.dataset.i === 'aktif') {
          islem('admin.yoneticiGuncelle', { yetkiliId: y.id, aktif: !y.aktif });
        } else {
          LX.onayla('Yetkiliyi çıkar', y.tamAd + ' yetkili listesinden çıkarılacak ve sisteme giremeyecek.', true)
            .then(function (e) { if (e) islem('admin.yoneticiSil', { yetkiliId: y.id }); });
        }
      });
    });
  }

  el('formYetkiliEkle').onsubmit = function (ev) {
    ev.preventDefault();
    var b = el('yeBtn'); b.disabled = true;
    api('admin.yoneticiEkle', {
      ad: el('yeAd').value, soyad: el('yeSoyad').value, eposta: el('yeEposta').value,
      sifre: el('yeSifre').value, rol: el('yeRol').value
    }).then(function (r) {
      bildir(r.mesaj, 'iyi');
      ['yeAd', 'yeSoyad', 'yeEposta', 'yeSifre'].forEach(function (i) { el(i).value = ''; });
      return yukle();
    }).catch(function (e) { bildir(e.message, 'hata'); })
      .then(function () { b.disabled = false; });
  };

  /* ================= AYARLAR ================= */
  function cizAyarlar() {
    var a = D.ayarlar;
    el('ayTakim').value = a.takim_adi || '';
    el('ayPencere').value = a.mazeret_pencere_saat;
    el('aySite').value = a.site_adresi || '';
    cizProgramSatirlar(a.program || []);
  }

  function cizProgramSatirlar(liste) {
    el('programSatirlar').innerHTML = liste.map(function (p, i) { return programSatir(p, i); }).join('');
    bagProgram();
  }
  function programSatir(p, i) {
    return '<div class="program-sat" data-i="' + i + '">' +
      '<label class="alan"><span>Gün</span><select data-f="gun">' +
        LX.GUNLER.slice(1).map(function (g, j) {
          return '<option value="' + (j + 1) + '"' + (Number(p.gun) === j + 1 ? ' selected' : '') + '>' + g + '</option>';
        }).join('') + '</select></label>' +
      '<label class="alan"><span>Başlangıç</span><input type="time" data-f="baslangic" value="' + kacir(p.baslangic || '16:30') + '"></label>' +
      '<label class="alan"><span>Bitiş</span><input type="time" data-f="bitis" value="' + kacir(p.bitis || '17:30') + '"></label>' +
      '<label class="alan" style="flex:2"><span>Başlık</span><input type="text" data-f="baslik" value="' + kacir(p.baslik || 'Takım Çalışması') + '"></label>' +
      '<button type="button" class="btn btn-k btn-tehlike" data-sil="1" style="margin-bottom:1px">Kaldır</button></div>';
  }
  function bagProgram() {
    el('programSatirlar').querySelectorAll('button[data-sil]').forEach(function (b) {
      b.onclick = function () { b.closest('.program-sat').remove(); };
    });
  }
  el('btnProgramEkle').onclick = function () {
    var kap = el('programSatirlar');
    kap.insertAdjacentHTML('beforeend', programSatir({ gun: 1, baslangic: '16:30', bitis: '17:30', baslik: 'Takım Çalışması' }, kap.children.length));
    bagProgram();
  };

  el('formAyar').onsubmit = function (ev) {
    ev.preventDefault();
    var pr = [];
    el('programSatirlar').querySelectorAll('.program-sat').forEach(function (s) {
      pr.push({
        gun: Number(s.querySelector('[data-f=gun]').value),
        baslangic: s.querySelector('[data-f=baslangic]').value,
        bitis: s.querySelector('[data-f=bitis]').value,
        baslik: s.querySelector('[data-f=baslik]').value || 'Takım Çalışması'
      });
    });
    var b = el('ayBtn'); b.disabled = true;
    api('admin.ayarKaydet', {
      takim_adi: el('ayTakim').value,
      mazeret_pencere_saat: Number(el('ayPencere').value),
      site_adresi: el('aySite').value,
      program: pr
    }).then(function (r) { bildir(r.mesaj, 'iyi'); return yukle(); })
      .catch(function (e) { bildir(e.message, 'hata'); })
      .then(function () { b.disabled = false; });
  };

  el('formSifre').onsubmit = function (ev) {
    ev.preventDefault();
    if (el('sfYeni').value !== el('sfYeni2').value) { bildir('Yeni şifreler birbiriyle aynı değil.', 'hata'); return; }
    var b = el('sfBtn'); b.disabled = true;
    api('yetkili.sifreDegistir', { eskiSifre: el('sfEski').value, yeniSifre: el('sfYeni').value })
      .then(function (r) {
        bildir(r.mesaj, 'iyi');
        ['sfEski', 'sfYeni', 'sfYeni2'].forEach(function (i) { el(i).value = ''; });
      })
      .catch(function (e) { bildir(e.message, 'hata'); })
      .then(function () { b.disabled = false; });
  };

  /* ---------- Ortak ---------- */
  function islem(action, veri) {
    LX.yukleniyor(true, 'İşleniyor…');
    api(action, veri)
      .then(function (r) { if (r && r.mesaj) bildir(r.mesaj, 'iyi'); return yukle(seciliCalisma); })
      .catch(function (e) { LX.yukleniyor(false); bildir(e.message, 'hata'); });
  }
  function ist(etiket, deger, alt, vurgu) {
    return '<div class="ist' + (vurgu ? ' vurgu' : '') + '"><div class="etiket">' + kacir(etiket) + '</div>' +
      '<div class="deger">' + kacir(deger) + '</div><div class="alt">' + kacir(alt || '') + '</div></div>';
  }
  function bosDurum(ikon, metin) {
    return '<div class="kart"><div class="bos-durum"><div class="ikon">' + ikon + '</div><p>' + kacir(metin) + '</p></div></div>';
  }

  /* ---------- Başlat ---------- */
  el('ceTarih').value = LX.bugunIso();
  el('urBas').value = LX.bugunIso();
  var son = new Date(Date.now() + 90 * 86400000);
  el('urBit').value = son.toISOString().slice(0, 10);
  yukle();
})();
