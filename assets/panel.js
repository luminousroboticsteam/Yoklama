/* =========================================================
   YÖNETİM PANELİ — admin / yönetici / kaptan  (sürüm 2.0)
   ========================================================= */
(function () {
  'use strict';
  var el = LX.el, api = LX.api, kacir = LX.kacir, bildir = LX.bildir;
  var oturum = LX.Oturum.gerek(['admin', 'yonetici', 'kaptan']);
  if (!oturum) return;

  var D = null, seciliCalisma = null, program = [], takvim = null, katSuzgec = null;

  /* ---------- Sekmeler ---------- */
  el('sekmeler').addEventListener('click', function (ev) {
    var b = ev.target.closest('button.sekme');
    if (!b) return;
    document.querySelectorAll('.sekme').forEach(function (x) { x.classList.toggle('aktif', x === b); });
    document.querySelectorAll('.bolum').forEach(function (s) { s.classList.toggle('aktif', s.id === 'b-' + b.dataset.b); });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  el('btnCikis').onclick = function () {
    LX.onayla('Çıkış yap', 'Oturumu kapatmak istiyor musun?').then(function (e) { if (e) LX.Oturum.cikis(); });
  };
  el('btnYenile').onclick = function () { yukle(); };

  /* ---------- Yükleme ---------- */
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
    var Y = D.yetkiler;
    el('takimAdi').textContent = D.takim || 'Luminous Robotik';
    el('panelAdi').textContent = D.benim.rolAdi + ' Paneli';
    document.title = D.benim.rolAdi + ' Paneli · ' + (D.takim || 'Luminous');
    el('kAd').textContent = D.benim.ad;
    var r = el('kRol');
    r.textContent = D.benim.rolAdi;
    r.className = 'rol-nisan ' + (LX.ROL_SINIF[D.benim.rol] || '');

    document.querySelectorAll('.sekme[data-yetki]').forEach(function (s) { s.hidden = !Y[s.dataset.yetki]; });
    el('linkKatilimim').hidden = !Y.kendiKatilimi;
    el('kartEtkinlikEkle').hidden = !Y.etkinlikYonetebilir;
    el('kartTakimAyar').hidden = !Y.ayarDegistirebilir;

    if (Y.mazeretKararVerebilir) {
      var n = (D.bekleyenMazeretler || []).length, s2 = el('sayacMazeret');
      s2.hidden = n === 0; s2.textContent = n;
    }

    cizTakvim();
    cizProgramOzet();
    cizHesap();
    if (Y.yoklamaAlabilir) { cizCalismaSecim(); cizYoklama(); cizUyeler(); }
    if (Y.mazeretKararVerebilir) cizMazeretler();
    if (Y.yetkiliAtayabilir) cizYetkililer();
    if (Y.ayarDegistirebilir) cizAyarlar();
  }

  /* ================= TAKVİM ================= */
  function cizTakvim() {
    var kap = el('takvimKap');
    if (!katSuzgec) {
      katSuzgec = LX.KatSuzgec(el('katSuzgec'), function () { if (takvim) takvim.ciz(); });
    }
    takvim = LX.Takvim(kap, D.calismalar, {
      etkinlikler: D.sezon || [],
      suzgec: function (e) { return katSuzgec.acik(e); },
      tatiller: D.tatiller || [],
      sinif: function (c) { return c.gecti ? '' : 'te-bekliyor'; },
      etkinlikDetay: function (e) {
        var kat = LX.kat(e.kategori);
        return '<div class="takvim-detay-sat etkinlik-sat" data-eid="' + kacir(e.id) + '">' +
          '<span class="nisan ' + kat.sinif + '">' + kacir(kat.ad) + '</span>' +
          '<span>' + (e.kilometre ? '★ ' : '') + kacir(e.baslik) + (e.saat ? ' · ' + kacir(e.saat) : '') + '</span>' +
          '<div class="sagda">' +
            (D.yetkiler.yoklamaAlabilir && e.yoklamaAcilabilir ? '<button class="btn btn-k" data-ei="cevir">Yoklama aç</button>' : '') +
            (D.yetkiler.etkinlikYonetebilir ? '<button class="btn btn-k btn-tehlike" data-ei="sil">Sil</button>' : '') +
          '</div></div>';
      },
      detay: function (c) {
        return '<div class="takvim-detay-sat" data-cid="' + kacir(c.id) + '">' +
          '<b>' + kacir(LX.yerelSaat(c.basISO) + ' – ' + LX.yerelSaat(c.bitISO)) + '</b>' +
          '<span>' + kacir(c.baslik) + (c.aciklama ? ' · ' + kacir(c.aciklama) : '') + '</span>' +
          '<div class="sagda">' +
            '<span class="nisan ' + (c.gecti ? 'ok-bos' : 'ok-bekliyor') + '">' + (c.gecti ? 'tamamlandı' : 'yaklaşan') + '</span>' +
            '<span class="nisan ' + (c.mazeretAcik ? 'ok-maz' : 'ok-bos') + '" title="Mazeret son: ' + kacir(LX.yerelZaman(c.mazeretSonISO)) + '">' +
              (c.mazeretAcik ? 'mazeret açık · ' + kacir(LX.kalanSure(c.mazeretSonISO)) : 'mazeret kapandı') + '</span>' +
            (D.yetkiler.yoklamaAlabilir ? '<button class="btn btn-k" data-i="yoklama">Yoklama</button>' : '') +
            '<button class="btn btn-k btn-tehlike" data-i="sil">Sil</button>' +
          '</div></div>';
      },
      detaySonrasi: function (det) { bagCalismaDugmeleri(det); bagEtkinlikDugmeleri(det); }
    });
    cizCalismaListe();
    cizEtkinlikListe();
  }

  function cizCalismaListe() {
    var liste = D.calismalar.slice(0, 60);
    el('calismaListe').innerHTML = liste.length
      ? '<div class="liste-kart">' + liste.map(function (c) {
          return '<div class="calisma-sat" data-cid="' + kacir(c.id) + '">' +
            '<div class="tarih"><b>' + kacir(LX.yerelTarih(c.basISO)) + '</b><span>' + kacir(c.baslik) +
              (c.aciklama ? ' · ' + kacir(c.aciklama) : '') + '</span></div>' +
            '<div class="saat">' + kacir(LX.yerelSaat(c.basISO) + ' – ' + LX.yerelSaat(c.bitISO)) + '</div>' +
            '<div class="sagda">' +
              '<span class="nisan ' + (c.gecti ? 'ok-bos' : 'ok-bekliyor') + '">' + (c.gecti ? 'tamamlandı' : 'yaklaşan') + '</span>' +
              (c.mazeretAcik ? '<span class="nisan ok-maz">mazeret açık</span>' : '') +
              (D.yetkiler.yoklamaAlabilir ? '<button class="btn btn-k" data-i="yoklama">Yoklama</button>' : '') +
              '<button class="btn btn-k btn-tehlike" data-i="sil">Sil</button>' +
            '</div></div>';
        }).join('') + '</div>' +
        (D.calismalar.length > 60 ? '<p class="yardim" style="margin-top:10px">En yakın 60 çalışma gösteriliyor. Tamamı takvimde.</p>' : '')
      : bosDurum('📅', 'Takvim boş. Tek çalışma ekle veya programdan üret.');
    bagCalismaDugmeleri(el('calismaListe'));
  }

  function bagCalismaDugmeleri(kap) {
    kap.querySelectorAll('[data-cid]').forEach(function (sat) {
      sat.querySelectorAll('button[data-i]').forEach(function (b) {
        b.onclick = function (ev) {
          ev.stopPropagation();
          var c = D.calismalar.filter(function (x) { return x.id === sat.dataset.cid; })[0];
          if (!c) return;
          if (b.dataset.i === 'yoklama') {
            seciliCalisma = c.id;
            document.querySelector('.sekme[data-b="yoklama"]').click();
            yukle(c.id);
          } else {
            LX.onayla('Çalışmayı sil', LX.yerelTarih(c.basISO) + ' çalışması ve ona ait tüm yoklama/mazeret kayıtları silinecek.', true)
              .then(function (e) { if (e) islem('takvim.calismaSil', { calismaId: c.id }); });
          }
        };
      });
    });
  }

  function cizEtkinlikListe() {
    var kap = el('etkinlikListe');
    var liste = (D.sezon || []);
    if (!liste.length) {
      kap.innerHTML = bosDurum('🗓️', 'Sezon takvimi boş. Apps Script\'te sezonTakvimiIceAktar() ile FRC takvimini içeri aktarabilir, diğerlerini buradan ekleyebilirsin.');
      return;
    }
    var bugun = D.bugun || LX.bugunIso();
    var yaklasan = liste.filter(function (e) { return !e.gecti; });
    var gecmis = liste.filter(function (e) { return e.gecti; }).reverse().slice(0, 10);

    function sat(e) {
      var kat = LX.kat(e.kategori);
      return '<div class="calisma-sat" data-eid="' + kacir(e.id) + '">' +
        '<div class="tarih"><b>' + kacir(LX.etkinlikTarih(e)) + '</b><span>' +
          (e.kilometre ? '★ ' : '') + kacir(e.baslik) + (e.aciklama ? ' · ' + kacir(e.aciklama) : '') + '</span></div>' +
        '<div class="saat">' + kacir(e.saat || '') + '</div>' +
        '<div class="sagda">' +
          '<span class="nisan ' + kat.sinif + '">' + kacir(kat.ad) + '</span>' +
          (e.gecti ? '<span class="nisan ok-bos">geçti</span>' : '') +
          (D.yetkiler.yoklamaAlabilir && !e.gecti && e.yoklamaAcilabilir ? '<button class="btn btn-k" data-ei="cevir">Yoklama aç</button>' : '') +
          (D.yetkiler.etkinlikYonetebilir ? '<button class="btn btn-k btn-tehlike" data-ei="sil">Sil</button>' : '') +
        '</div></div>';
    }

    kap.innerHTML =
      (yaklasan.length ? '<div class="liste-kart">' + yaklasan.map(sat).join('') + '</div>' :
        '<div class="kart"><div class="bos-durum"><p>Yaklaşan takvim kaydı yok.</p></div></div>') +
      (gecmis.length ? '<div class="baslik-satiri" style="margin-top:18px"><div><h2 style="font-size:15px;color:var(--soluk)">Geçmiş kayıtlar</h2></div></div>' +
        '<div class="liste-kart">' + gecmis.map(sat).join('') + '</div>' : '');
    bagEtkinlikDugmeleri(kap);
  }

  function bagEtkinlikDugmeleri(kap) {
    kap.querySelectorAll('[data-eid]').forEach(function (sat) {
      sat.querySelectorAll('button[data-ei]').forEach(function (b) {
        b.onclick = function (ev) {
          ev.stopPropagation();
          var e = (D.sezon || []).filter(function (x) { return x.id === sat.dataset.eid; })[0];
          if (!e) return;
          if (b.dataset.ei === 'sil') {
            LX.onayla('Takvim kaydını sil', '"' + e.baslik + '" takvimden kaldırılacak.', true)
              .then(function (ok) { if (ok) islem('sezon.sil', { kayitId: e.id }); });
          } else {
            etkinlikCevir(e);
          }
        };
      });
    });
  }

  /** Etkinlik kaydı için yoklama açarken saat sorulur. */
  function etkinlikCevir(e) {
    var saat = prompt('"' + e.baslik + '" için çalışma saatleri\n\nBaşlangıç-bitiş, örnek: 16:30-17:30', '16:30-17:30');
    if (!saat) return;
    var p = String(saat).split('-');
    if (p.length !== 2) { bildir('Saati 16:30-17:30 biçiminde yaz.', 'hata'); return; }
    var tarih = e.baslangic;
    if (e.bitis && e.bitis !== e.baslangic) {
      tarih = prompt('Bu etkinlik ' + e.baslangic + ' – ' + e.bitis + ' arası sürüyor.\nHangi gün için çalışma açılsın? (YYYY-AA-GG)', e.baslangic);
      if (!tarih) return;
    }
    islem('sezon.yoklamaAc', { kayitId: e.id, tarih: tarih.trim(),
      baslangic: p[0].trim(), bitis: p[1].trim() });
  }

  // "Yoklama da aç" seçeneği yalnızca Etkinlik kategorisinde görünür
  document.querySelectorAll('input[name=eekat]').forEach(function (r) {
    r.addEventListener('change', function () {
      var etk = (r.value === 'etkinlik' || r.value === 'gorev') && r.checked;
      el('eeYoklamaAlan').hidden = !etk;
      if (!etk) el('eeYoklama').checked = false;
    });
  });

  /** "16:30–17:30" / "16:30" gibi metinden başlangıç-bitiş çıkarır. */
  function saatAyikla(metin) {
    var m = String(metin || '').match(/(\d{1,2}:\d{2})\D+(\d{1,2}:\d{2})/);
    if (m) return [m[1].padStart(5, '0'), m[2].padStart(5, '0')];
    var t = String(metin || '').match(/(\d{1,2}:\d{2})/);
    if (t) {
      var bas = t[1].padStart(5, '0');
      var sa = Number(bas.slice(0, 2)) + 1;
      return [bas, String(sa).padStart(2, '0') + bas.slice(2)];
    }
    return ['16:30', '17:30'];
  }

  el('formEtkinlikEkle').onsubmit = function (ev) {
    ev.preventDefault();
    var kat = document.querySelector('input[name=eekat]:checked');
    var yoklamaIster = el('eeYoklama').checked && kat && (kat.value === 'etkinlik' || kat.value === 'gorev');
    var eBas = el('eeBas').value, eSaat = el('eeSaat').value;
    var b = el('eeBtn'); b.disabled = true;
    api('sezon.ekle', {
      baslik: el('eeBaslik').value, kategori: kat ? kat.value : 'etkinlik',
      baslangic: el('eeBas').value, bitis: el('eeBit').value || el('eeBas').value,
      saat: el('eeSaat').value, aciklama: el('eeAciklama').value,
      kilometre: el('eeKilometre').checked
    }).then(function (r) {
      if (!yoklamaIster || !r.id) { bildir(r.mesaj, 'iyi'); return r; }
      var sa = saatAyikla(eSaat);
      return api('sezon.yoklamaAc', { kayitId: r.id, tarih: eBas, baslangic: sa[0], bitis: sa[1] })
        .then(function () {
          bildir(r.mesaj + ' · yoklama açıldı (' + sa[0] + '–' + sa[1] + ')', 'iyi');
          return r;
        })
        .catch(function (e) { bildir(r.mesaj + ' — ama yoklama açılamadı: ' + e.message, 'hata'); return r; });
    }).then(function () {
      ['eeBaslik', 'eeSaat', 'eeAciklama', 'eeBit'].forEach(function (i) { el(i).value = ''; });
      el('eeKilometre').checked = false;
      el('eeYoklama').checked = false;
      return yukle();
    }).catch(function (e) { bildir(e.message, 'hata'); })
      .then(function () { b.disabled = false; });
  };

  function cizProgramOzet() {
    el('programOzetKutu').innerHTML = program.length
      ? program.map(function (p) {
          return '<span class="program-pul">' + kacir(LX.GUNLER[p.gun] + ' · ' + p.baslangic + '–' + p.bitis) + '</span>';
        }).join('')
      : '<span style="color:var(--soluk);font-size:13px">Program tanımlı değil.</span>';
  }

  /** Tarih/saat değişince mazeret son tarihini otomatik öner. */
  function mazeretSonOner() {
    var t = el('ceTarih').value, b = el('ceBit').value;
    if (!t || !b) return;
    var d = new Date(t + 'T' + b + ':00');
    d.setHours(d.getHours() + Number(D && D.pencereSaat ? D.pencereSaat : 2));
    el('ceMazeretSon').value = LX.yerelGun(d.toISOString()) + 'T' + LX.yerelSaat(d.toISOString());
  }
  ['ceTarih', 'ceBit'].forEach(function (i) { el(i).addEventListener('change', mazeretSonOner); });

  el('formCalismaEkle').onsubmit = function (ev) {
    ev.preventDefault();
    var b = el('ceBtn'); b.disabled = true;
    api('takvim.calismaEkle', {
      tarih: el('ceTarih').value, baslangic: el('ceBas').value, bitis: el('ceBit').value,
      baslik: el('ceBaslik').value, aciklama: el('ceAciklama').value,
      mazeretSon: el('ceMazeretSon').value.replace('T', ' '),
      bildirimGonder: el('ceBildirim').checked
    }).then(function (r) {
      bildir(r.mesaj, 'iyi');
      el('ceBaslik').value = ''; el('ceAciklama').value = '';
      return yukle();
    }).catch(function (e) { bildir(e.message, 'hata'); })
      .then(function () { b.disabled = false; });
  };

  document.querySelectorAll('[data-hizli]').forEach(function (b) {
    b.onclick = function () {
      var bas = new Date();
      var bit = new Date(Date.now() + Number(b.dataset.hizli) * 86400000);
      el('urBas').value = LX.yerelGun(bas.toISOString());
      el('urBit').value = LX.yerelGun(bit.toISOString());
    };
  });

  el('formUret').onsubmit = function (ev) {
    ev.preventDefault();
    var b = el('urBtn'); b.disabled = true; LX.yukleniyor(true, 'Takvim oluşturuluyor…');
    api('takvim.programUret', { baslangicTarih: el('urBas').value, bitisTarih: el('urBit').value })
      .then(function (r) { bildir(r.mesaj, 'iyi'); return yukle(); })
      .catch(function (e) { LX.yukleniyor(false); bildir(e.message, 'hata'); })
      .then(function () { b.disabled = false; });
  };

  /* ================= YOKLAMA ================= */
  function cizCalismaSecim() {
    var s = el('yoklamaCalisma');
    if (!D.calismalar.length) {
      s.innerHTML = '<option value="">Henüz çalışma yok</option>';
      el('calismaBilgi').innerHTML = ''; return;
    }
    s.innerHTML = D.calismalar.map(function (c) {
      return '<option value="' + kacir(c.id) + '"' + (c.id === seciliCalisma ? ' selected' : '') + '>' +
        kacir(LX.yerelTarih(c.basISO) + ' · ' + LX.yerelSaat(c.basISO) + '-' + LX.yerelSaat(c.bitISO) + (c.gecti ? '' : '  · (henüz olmadı)')) +
        '</option>';
    }).join('');
    s.onchange = function () { yukle(s.value); };

    var c = D.secili;
    el('calismaBilgi').innerHTML = c ? ('<div style="padding-top:22px">' +
      '<b>' + kacir(c.baslik) + '</b>' +
      (c.aciklama ? '<div style="color:var(--soluk);font-size:13px">' + kacir(c.aciklama) + '</div>' : '') +
      '<div style="color:var(--soluk);font-size:12.5px;margin-top:5px">' +
        (c.gecti ? 'Tamamlandı.' : 'Henüz gerçekleşmedi; katılım oranına katılmaz.') +
        ' Mazeret son: <b>' + kacir(LX.yerelZaman(c.mazeretSonISO)) + '</b> ' +
        (c.mazeretAcik ? '<span class="nisan ok-maz">açık</span>' : '<span class="nisan ok-bos">kapandı</span>') +
      '</div></div>') : '';
  }

  function cizYoklama() {
    var hedef = el('yoklamaTablo'), arac = el('yoklamaArac');
    if (!D.secili) {
      hedef.innerHTML = bosDurum('📅', 'Yoklama almak için önce takvimden bir çalışma ekle.');
      el('yoklamaOzet').innerHTML = ''; arac.hidden = true; return;
    }
    var t = D.tablo || [];
    if (!t.length) {
      hedef.innerHTML = bosDurum('👥', 'Aktif üye yok. Üyeler sekmesinden üye ekle.');
      el('yoklamaOzet').innerHTML = ''; arac.hidden = true; return;
    }
    arac.hidden = false;

    var sayim = { var: 0, yok: 0, mazeretli: 0 }, isaretsiz = 0;
    t.forEach(function (x) {
      sayim[x.nihai] = (sayim[x.nihai] || 0) + 1;
      if (x.isaret === 'bos') isaretsiz++;
    });
    var katilim = (sayim.var + sayim.yok) > 0 ? Math.round(sayim.var / (sayim.var + sayim.yok) * 100) : 0;

    el('yoklamaOzet').innerHTML =
      ist('Katılım', '%' + katilim, sayim.var + ' / ' + (sayim.var + sayim.yok), true) +
      ist('Var', sayim.var, 'geldi', false, 'yesil') +
      ist('Yok', sayim.yok, 'gelmedi', false, 'kirmizi') +
      ist('Mazeretli', sayim.mazeretli, 'onaylı', false, 'sari') +
      ist('İşaretsiz', isaretsiz, isaretsiz ? 'bekliyor' : 'hepsi tamam');

    el('yoklamaIlerleme').innerHTML =
      '<b>' + (t.length - isaretsiz) + '/' + t.length + '</b> işaretlendi' +
      '<div class="cubuk ' + (isaretsiz === 0 ? 'iyi' : 'orta') + '" style="width:110px;margin:0">' +
      '<i style="width:' + Math.round((t.length - isaretsiz) / t.length * 100) + '%"></i></div>';

    hedef.innerHTML = '<div class="tablo-sar"><table><thead><tr>' +
        '<th>Üye</th><th class="ortala">İşaretle</th><th class="ortala">Nihai durum</th><th>Mazeret</th>' +
      '</tr></thead><tbody>' +
      t.map(function (u) {
        return '<tr data-uye="' + kacir(u.uyeId) + '" data-ad="' + kacir(u.tamAd.toLocaleLowerCase('tr')) + '"' +
          (u.isaret === 'bos' ? ' class="isaretsiz"' : '') + '>' +
          '<td class="ad-hucre">' + kacir(u.tamAd) +
            (u.kaynak === 'kaptan' ? ' <span class="nisan rol-kaptan">kaptan</span>' : '') +
            (u.isaretleyen ? '<div style="font-size:11px;color:var(--soluk);font-weight:400">' + kacir(u.isaretleyen) + '</div>' : '') + '</td>' +
          '<td class="ortala"><div class="secici">' +
            sec('var', 'Var', u.isaret) + sec('yok', 'Yok', u.isaret) + sec('mazeretli', 'Mazeretli', u.isaret) +
          '</div>' + (u.isaret !== 'bos' ? '<div style="margin-top:5px"><button class="btn btn-sessiz btn-k" data-temizle="1">temizle</button></div>' : '') + '</td>' +
          '<td class="ortala"><span class="nisan ' + LX.DURUM_ETIKET[u.nihai].sinif + '">' + LX.DURUM_ETIKET[u.nihai].ad + '</span></td>' +
          '<td>' + mazeretHucre(u.mazeret) + '</td></tr>';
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
    filtrele();
  }

  function filtrele() {
    var q = (el('araUye').value || '').toLocaleLowerCase('tr').trim();
    var sadece = el('sadeceIsaretsiz').checked;
    document.querySelectorAll('#yoklamaTablo tr[data-uye]').forEach(function (tr) {
      var gizle = (q && tr.dataset.ad.indexOf(q) < 0) || (sadece && !tr.classList.contains('isaretsiz'));
      tr.classList.toggle('gizli', gizle);
    });
  }
  el('araUye').addEventListener('input', filtrele);
  el('sadeceIsaretsiz').addEventListener('change', filtrele);

  document.querySelectorAll('[data-toplu]').forEach(function (b) {
    b.onclick = function () {
      var durum = b.dataset.toplu;
      LX.onayla('Toplu işaretleme',
        'Henüz işaretlenmemiş tüm üyeler "' + (durum === 'var' ? 'var' : 'yok') + '" olarak işaretlenecek. Zaten işaretli olanlara dokunulmaz.')
        .then(function (e) {
          if (!e) return;
          LX.yukleniyor(true, 'İşaretleniyor…');
          api('yetkili.topluIsaretle', { calismaId: seciliCalisma, durum: durum, sadeceBos: true })
            .then(function (r) { bildir(r.mesaj, 'iyi'); return yukle(seciliCalisma); })
            .catch(function (er) { LX.yukleniyor(false); bildir(er.message, 'hata'); });
        });
    };
  });

  function sec(deger, ad, mevcut) {
    var sinif = { var: 'sec-var', yok: 'sec-yok', mazeretli: 'sec-maz' }[deger];
    return '<button type="button" data-durum="' + deger + '" class="' + sinif + (mevcut === deger ? ' secili' : '') + '">' + ad + '</button>';
  }

  function mazeretHucre(m) {
    if (!m) return '<span style="color:var(--soluk);font-size:13px">—</span>';
    var n = { bekliyor: 'ok-bekliyor', onaylandi: 'ok-var', reddedildi: 'ok-yok' }[m.durum];
    var a = { bekliyor: 'Onay bekliyor', onaylandi: 'Onaylandı', reddedildi: 'Reddedildi' }[m.durum];
    var h = '<span class="nisan ' + n + '">' + a + '</span>' +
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
              (m.ileriTarihli ? '<span class="nisan ok-maz">ileri tarihli</span>' : '') +
              '<span style="color:var(--soluk);font-size:13px">' + kacir(m.calisma) + '</span>' +
              '<span class="ne-zaman">' + kacir(m.gonderim) + '</span></div>' +
            '<div class="mazeret-metin">' + kacir(m.gerekce) + '</div>' +
            '<div class="mazeret-islem">' +
              '<button class="btn btn-basari" data-karar="onayla" data-mid="' + kacir(m.id) + '">Mazereti onayla</button>' +
              '<button class="btn btn-tehlike" data-karar="reddet" data-mid="' + kacir(m.id) + '">Reddet</button></div></div>';
        }).join('')
      : bosDurum('✅', 'Bekleyen mazeret yok.');
    b.querySelectorAll('button[data-karar]').forEach(function (btn) {
      btn.onclick = function () { karar(btn.dataset.mid, btn.dataset.karar); };
    });

    el('gecmisListe').innerHTML = D.gecmisMazeretler.length
      ? '<div class="tablo-sar"><table><thead><tr><th>Üye</th><th>Çalışma</th><th>Gerekçe</th><th>Sonuç</th><th>Karar</th></tr></thead><tbody>' +
        D.gecmisMazeretler.map(function (m) {
          return '<tr><td class="ad-hucre">' + kacir(m.uyeAd) + '</td>' +
            '<td style="white-space:nowrap">' + kacir(m.calisma) + '</td>' +
            '<td style="max-width:320px">' + kacir(m.gerekce) + '</td>' +
            '<td><span class="nisan ' + (m.durum === 'onaylandi' ? 'ok-var' : 'ok-yok') + '">' +
              (m.durum === 'onaylandi' ? 'Onaylandı' : 'Reddedildi') + '</span></td>' +
            '<td style="font-size:12.5px;color:var(--soluk);white-space:nowrap">' + kacir(m.karar) +
              (m.kararVeren ? '<br>' + kacir(m.kararVeren) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : bosDurum('🗂️', 'Henüz karara bağlanmış mazeret yok.');
  }

  /* ================= ÜYELER ================= */
  function cizUyeler() {
    el('uyeTablo').innerHTML = D.uyeler.length
      ? '<div class="tablo-sar"><table><thead><tr>' +
          '<th>Üye</th><th class="ortala">Katılım dağılımı<div style="font-weight:500;text-transform:none;letter-spacing:0;font-size:10.5px;margin-top:2px">' +
          '<span style="color:#15803d">katıldı</span> · <span style="color:#b45309">mazeretli</span> · <span style="color:#b91c1c">mazeretsiz</span></div></th>' +
          '<th>Giriş bilgisi</th><th class="sag">İşlem</th></tr></thead><tbody>' +
        D.uyeler.map(function (u) {
          var y = LX.yuzdeler(u.ist);
          return '<tr data-id="' + kacir(u.id) + '">' +
            '<td class="ad-hucre">' + kacir(u.tamAd) +
              (u.aktif ? '' : ' <span class="nisan ok-pasif">pasif</span>') +
              (u.kaynak === 'kaptan' ? ' <span class="nisan rol-kaptan">kaptan</span>' : '') +
              (u.ekleyen ? '<div style="font-size:11.5px;color:var(--soluk);font-weight:400">ekleyen: ' + kacir(u.ekleyen) + '</div>' : '') + '</td>' +
            '<td class="ortala" style="min-width:178px">' +
              '<div style="display:flex;justify-content:center;gap:9px;font-size:13px;font-weight:650;font-variant-numeric:tabular-nums">' +
                '<span style="color:#15803d">%' + y.var + '</span><span style="color:#b45309">%' + y.maz + '</span><span style="color:#b91c1c">%' + y.yok + '</span></div>' +
              LX.yiginCubuk(y) +
              '<div style="font-size:11.5px;color:var(--soluk);margin-top:4px">' + u.ist.toplam + ' çalışma</div></td>' +
            '<td style="font-size:12.5px"><b>' + kacir(u.kullanici_adi || '—') + '</b>' +
              '<div style="color:var(--soluk)">' + (kacir(u.eposta) || 'e-posta yok') + '</div></td>' +
            '<td class="sag"><div class="satir-islem">' +
              (u.kaynak === 'kaptan'
                ? (D.yetkiler.kaptanAtayabilir
                    ? '<button class="btn btn-k" data-i="uyeYap">Üyeliğe al</button>'
                    : '<span style="font-size:12px;color:var(--soluk)">yetkili hesabı</span>')
                : (D.yetkiler.kaptanAtayabilir && u.aktif
                    ? '<button class="btn btn-k" data-i="kaptanYap">Kaptan yap</button> ' : '') +
                  '<button class="btn btn-k" data-i="sifre">Şifre</button> ' +
                  '<button class="btn btn-k" data-i="eposta">E-posta</button> ' +
                  '<button class="btn btn-k" data-i="aktif">' + (u.aktif ? 'Pasifleştir' : 'Aktifleştir') + '</button> ' +
                  '<button class="btn btn-k btn-tehlike" data-i="sil">Sil</button>') +
            '</div></td></tr>';
        }).join('') + '</tbody></table></div>'
      : bosDurum('👥', 'Henüz üye yok.');

    el('uyeTablo').querySelectorAll('tr[data-id]').forEach(function (tr) {
      var u = D.uyeler.filter(function (x) { return x.id === tr.dataset.id; })[0];
      tr.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-i]');
        if (!b || !u) return;
        if (b.dataset.i === 'kaptanYap') {
          LX.onayla('Kaptan yap', '“' + u.tamAd + '” kaptan olacak. Şifresi ve katılım geçmişi aynen kalır. ' +
            'Kaptanlar kendi katılımını görür ve mazeret bildirir; mazeret onayı ile takvime ekleme izinlerini ' +
            'Yetkililer sekmesinden ayrıca açabilirsin.')
            .then(function (ok) { if (ok) islem('uye.kaptanYap', { uyeId: u.id }); });
        } else if (b.dataset.i === 'uyeYap') {
          LX.onayla('Üyeliğe al', '“' + u.tamAd + '” tekrar normal üye olacak, kaptan izinleri kalkacak. ' +
            'Şifresi ve katılım geçmişi aynen kalır.')
            .then(function (ok) { if (ok) islem('uye.uyeYap', { yetkiliId: u.id }); });
        } else if (b.dataset.i === 'sifre') {
          var s = prompt('“' + u.tamAd + '” için yeni şifre (en az 4 karakter):');
          if (s) islem('yetkili.uyeGuncelle', { uyeId: u.id, sifre: s });
        } else if (b.dataset.i === 'eposta') {
          var e = prompt('“' + u.tamAd + '” için e-posta adresi (boş bırakırsan silinir):', u.eposta || '');
          if (e !== null) islem('yetkili.uyeGuncelle', { uyeId: u.id, eposta: e });
        } else if (b.dataset.i === 'aktif') {
          islem('yetkili.uyeGuncelle', { uyeId: u.id, aktif: !u.aktif });
        } else {
          LX.onayla('Üyeyi sil', u.tamAd + ' ve tüm kayıtları silinecek. Geri alınamaz.', true)
            .then(function (ok) { if (ok) islem('yetkili.uyeSil', { uyeId: u.id }); });
        }
      });
    });
  }

  el('formUyeEkle').onsubmit = function (ev) {
    ev.preventDefault();
    var b = el('ueBtn'); b.disabled = true;
    api('yetkili.uyeEkle', {
      ad: el('ueAd').value, soyad: el('ueSoyad').value, sifre: el('ueSifre').value,
      eposta: el('ueEposta').value, kullaniciAdi: el('ueKullanici').value
    }).then(function (r) {
      bildir(r.mesaj, 'iyi');
      ['ueAd', 'ueSoyad', 'ueSifre', 'ueEposta', 'ueKullanici'].forEach(function (i) { el(i).value = ''; });
      el('ueAd').focus();
      return yukle();
    }).catch(function (e) { bildir(e.message, 'hata'); })
      .then(function () { b.disabled = false; });
  };

  /* ================= YETKİLİLER ================= */
  el('yeRol').addEventListener('change', function () {
    el('yeTakipAlan').hidden = el('yeRol').value !== 'kaptan';
  });
  el('eeBas').value = LX.bugunIso();

  function cizYetkililer() {
    el('yetkiliTablo').innerHTML = '<div class="tablo-sar"><table><thead><tr>' +
        '<th>Kişi</th><th>Giriş bilgisi</th><th class="ortala">Görev</th><th class="ortala">Durum</th><th class="sag">İşlem</th>' +
      '</tr></thead><tbody>' +
      D.yetkililer.map(function (y) {
        return '<tr data-id="' + kacir(y.id) + '">' +
          '<td class="ad-hucre">' + kacir(y.tamAd) + (y.kendisi ? ' <span class="nisan ok-bekliyor">sen</span>' : '') +
            (y.rol === 'kaptan' && (y.etkinlikYetkisi || y.mazeretYetkisi)
              ? '<div style="font-size:11.5px;color:var(--soluk);font-weight:400">' +
                [y.etkinlikYetkisi ? 'takvime ekleme' : '',
                 y.mazeretYetkisi ? 'mazeret onayı' : ''].filter(Boolean).join(' · ') + ' açık</div>'
              : '') + '</td>' +
          '<td style="font-size:12.5px"><b>' + kacir(y.kullanici_adi || '—') + '</b><div style="color:var(--soluk)">' + kacir(y.eposta) + '</div></td>' +
          '<td class="ortala"><span class="nisan ' + (LX.ROL_SINIF[y.rol] || '') + '">' + kacir(y.rolAdi) + '</span></td>' +
          '<td class="ortala"><span class="nisan ' + (y.aktif ? 'ok-var' : 'ok-pasif') + '">' + (y.aktif ? 'aktif' : 'pasif') + '</span></td>' +
          '<td class="sag"><div class="satir-islem">' +
            '<button class="btn btn-k" data-i="sifre">Şifre</button> ' +
            (y.kendisi ? '' :
              '<button class="btn btn-k" data-i="gorev">Görev</button> ' +
              (y.rol === 'kaptan' ? '<button class="btn btn-k" data-i="etkinlik">Takvim ' + (y.etkinlikYetkisi ? 'kapat' : 'aç') + '</button> ' +
                '<button class="btn btn-k" data-i="mazeret">Mazeret ' + (y.mazeretYetkisi ? 'kapat' : 'aç') + '</button> ' : '') +
              '<button class="btn btn-k" data-i="aktif">' + (y.aktif ? 'Pasifleştir' : 'Aktifleştir') + '</button> ' +
              '<button class="btn btn-k btn-tehlike" data-i="sil">Çıkar</button>') +
          '</div></td></tr>';
      }).join('') + '</tbody></table></div>';

    el('yetkiliTablo').querySelectorAll('tr[data-id]').forEach(function (tr) {
      var y = D.yetkililer.filter(function (x) { return x.id === tr.dataset.id; })[0];
      tr.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-i]');
        if (!b || !y) return;
        if (b.dataset.i === 'sifre') {
          var s = prompt('“' + y.tamAd + '” için yeni şifre (en az 6 karakter):');
          if (s) islem('admin.yetkiliGuncelle', { yetkiliId: y.id, sifre: s });
        } else if (b.dataset.i === 'gorev') {
          var r = prompt('“' + y.tamAd + '” için yeni görev yaz:\n\nadmin · yonetici · kaptan', y.rol);
          if (!r) return;
          r = r.trim().toLowerCase();
          if (['admin', 'yonetici', 'kaptan'].indexOf(r) < 0) { bildir('Görev admin, yonetici veya kaptan olmalı.', 'hata'); return; }
          islem('admin.yetkiliGuncelle', { yetkiliId: y.id, rol: r });
        } else if (b.dataset.i === 'etkinlik') {
          islem('admin.yetkiliGuncelle', { yetkiliId: y.id, etkinlikYetkisi: !y.etkinlikYetkisi });
        } else if (b.dataset.i === 'mazeret') {
          islem('admin.yetkiliGuncelle', { yetkiliId: y.id, mazeretYetkisi: !y.mazeretYetkisi });
        } else if (b.dataset.i === 'aktif') {
          islem('admin.yetkiliGuncelle', { yetkiliId: y.id, aktif: !y.aktif });
        } else {
          LX.onayla('Yetkiliyi çıkar', y.tamAd + ' artık sisteme giremeyecek.', true)
            .then(function (ok) { if (ok) islem('admin.yetkiliSil', { yetkiliId: y.id }); });
        }
      });
    });
  }

  el('formYetkiliEkle').onsubmit = function (ev) {
    ev.preventDefault();
    var b = el('yeBtn'); b.disabled = true;
    api('admin.yetkiliEkle', {
      ad: el('yeAd').value, soyad: el('yeSoyad').value, eposta: el('yeEposta').value,
      sifre: el('yeSifre').value, rol: el('yeRol').value,
      etkinlikYetkisi: el('yeEtkinlik').checked,
      mazeretYetkisi: el('yeMazeret').checked
    }).then(function (r) {
      bildir(r.mesaj, 'iyi');
      ['yeAd', 'yeSoyad', 'yeEposta', 'yeSifre'].forEach(function (i) { el(i).value = ''; });
      el('yeEtkinlik').checked = false; el('yeMazeret').checked = false;
      return yukle();
    }).catch(function (e) { bildir(e.message, 'hata'); })
      .then(function () { b.disabled = false; });
  };

  /* ================= AYARLAR ================= */
  function cizHesap() {
    var tz = LX.saatDilimi();
    el('hesapBilgi').innerHTML = '<div class="tablo-sar"><table><tbody>' +
      sat('Ad soyad', D.benim.ad) + sat('Görev', D.benim.rolAdi) +
      sat('Kullanıcı adı', D.benim.kullanici_adi || '—') +
      sat('E-posta', D.benim.eposta || '—') +
      sat('Saatler', 'Senin saat dilimine göre' + (tz ? ' (' + tz + ')' : '')) +
      '</tbody></table></div>' +
      (tz && D.takimSaatDilimi && tz !== D.takimSaatDilimi
        ? '<div class="tz-not">Takımın saat dilimi <b>' + kacir(D.takimSaatDilimi) +
          '</b>. Sen başka bir saat dilimindesin, bu yüzden saatler sana göre gösteriliyor.</div>' : '');
  }
  function sat(e, d) {
    return '<tr><td style="color:var(--soluk);width:220px">' + kacir(e) + '</td><td style="font-weight:600">' + kacir(d) + '</td></tr>';
  }

  function cizAyarlar() {
    var a = D.ayarlar;
    el('ayTakim').value = a.takim_adi || '';
    el('ayPencere').value = a.mazeret_pencere_saat;
    el('aySite').value = a.site_adresi || '';
    cizProgramSatirlar(a.program || []);
  }
  function cizProgramSatirlar(l) {
    el('programSatirlar').innerHTML = l.map(programSatir).join('');
    bagProgram();
    if (el('ayKayitKodu')) {
      el('ayKayitKodu').value = D.kayitKodu || '';
      el('ayKayitAcik').checked = !!D.kayitAcik;
    }
    var t = (D.tatiller || []).slice();
    el('tatilSatirlar').innerHTML = t.length ? t.map(tatilSatir).join('')
      : '<p class="yardim">Tatil tanımlı değil — hiçbir gün atlanmaz.</p>';
    bagTatil();
  }
  function tatilSatir(t) {
    return '<div class="program-sat tatil-sat">' +
      '<label class="alan"><span>Başlangıç</span><input type="date" data-f="bas" value="' + kacir(t.bas || '') + '"></label>' +
      '<label class="alan"><span>Bitiş</span><input type="date" data-f="bit" value="' + kacir(t.bit || t.bas || '') + '"></label>' +
      '<label class="alan" style="flex:2"><span>Adı</span><input type="text" data-f="ad" value="' + kacir(t.ad || '') + '" placeholder="Yarıyıl tatili"></label>' +
      '<button type="button" class="btn btn-k btn-tehlike" data-sil="1" style="margin-bottom:1px">Kaldır</button></div>';
  }
  function bagTatil() {
    el('tatilSatirlar').querySelectorAll('button[data-sil]').forEach(function (b) {
      b.onclick = function () { b.closest('.tatil-sat').remove(); };
    });
  }
  function programSatir(p) {
    return '<div class="program-sat">' +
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
  el('btnTatilEkle').onclick = function () {
    var y = el('tatilSatirlar');
    if (!y.querySelector('.tatil-sat')) y.innerHTML = '';
    y.insertAdjacentHTML('beforeend', tatilSatir({ bas: '', bit: '', ad: '' }));
    bagTatil();
  };
  el('btnProgramEkle').onclick = function () {
    el('programSatirlar').insertAdjacentHTML('beforeend',
      programSatir({ gun: 1, baslangic: '16:30', bitis: '17:30', baslik: 'Takım Çalışması' }));
    bagProgram();
  };

  el('formAyar').onsubmit = function (ev) {
    ev.preventDefault();
    var pr = [];
    el('programSatirlar').querySelectorAll('.program-sat').forEach(function (s) {
      pr.push({ gun: Number(s.querySelector('[data-f=gun]').value),
                baslangic: s.querySelector('[data-f=baslangic]').value,
                bitis: s.querySelector('[data-f=bitis]').value,
                baslik: s.querySelector('[data-f=baslik]').value || 'Takım Çalışması' });
    });
    var tat = [], tatHata = '';
    el('tatilSatirlar').querySelectorAll('.tatil-sat').forEach(function (s) {
      var bas = s.querySelector('[data-f=bas]').value;
      var bit = s.querySelector('[data-f=bit]').value || bas;
      var ad = s.querySelector('[data-f=ad]').value.trim();
      if (!bas) { tatHata = 'Her tatilin başlangıç tarihi olmalı.'; return; }
      if (bit < bas) { tatHata = '"' + (ad || bas) + '" tatilinin bitişi başlangıcından önce.'; return; }
      tat.push({ bas: bas, bit: bit, ad: ad || 'Tatil' });
    });
    if (tatHata) { bildir(tatHata, 'hata'); return; }
    var b = el('ayBtn'); b.disabled = true;
    api('admin.ayarKaydet', { takim_adi: el('ayTakim').value,
      mazeret_pencere_saat: Number(el('ayPencere').value),
      site_adresi: el('aySite').value, program: pr, tatiller: tat,
      kayitKodu: el('ayKayitKodu').value.trim(),
      kayitAcik: el('ayKayitAcik').checked })
      .then(function (r) { bildir(r.mesaj, 'iyi'); return yukle(); })
      .catch(function (e) { bildir(e.message, 'hata'); })
      .then(function () { b.disabled = false; });
  };

  el('formSifre').onsubmit = function (ev) {
    ev.preventDefault();
    if (el('sfYeni').value !== el('sfYeni2').value) { bildir('Yeni şifreler aynı değil.', 'hata'); return; }
    var b = el('sfBtn'); b.disabled = true;
    api('yetkili.sifreDegistir', { eskiSifre: el('sfEski').value, yeniSifre: el('sfYeni').value })
      .then(function (r) { bildir(r.mesaj, 'iyi'); ['sfEski', 'sfYeni', 'sfYeni2'].forEach(function (i) { el(i).value = ''; }); })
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
  function ist(etiket, deger, alt, vurgu, renk) {
    return '<div class="ist' + (vurgu ? ' vurgu' : '') + (renk ? ' ' + renk : '') + '">' +
      '<div class="etiket">' + kacir(etiket) + '</div><div class="deger">' + kacir(deger) + '</div>' +
      '<div class="alt">' + kacir(alt || '') + '</div></div>';
  }
  function bosDurum(i, m) {
    return '<div class="kart"><div class="bos-durum"><div class="ikon">' + i + '</div><p>' + kacir(m) + '</p></div></div>';
  }

  /* ---------- Başlat ---------- */
  el('ceTarih').value = LX.bugunIso();
  el('urBas').value = LX.bugunIso();
  el('urBit').value = LX.yerelGun(new Date(Date.now() + 90 * 86400000).toISOString());
  mazeretSonOner();
  yukle();
})();
