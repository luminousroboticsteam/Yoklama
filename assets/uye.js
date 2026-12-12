/* =========================================================
   ÜYE PANELİ  (sürüm 2.0) — katılım takibi açık kaptanlar da kullanır
   ========================================================= */
(function () {
  'use strict';
  var el = LX.el, api = LX.api, kacir = LX.kacir, bildir = LX.bildir;
  var oturum = LX.Oturum.gerek(['uye', 'kaptan']);
  if (!oturum) return;
  var D = null, takvim = null, katSuzgec = null;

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

  function yukle() {
    LX.yukleniyor(true);
    return api('uye.panel', {})
      .then(function (d) { D = d; ciz(); })
      .catch(function (e) { bildir(e.message, 'hata'); })
      .then(function () { LX.yukleniyor(false); });
  }

  function ciz() {
    el('takimAdi').textContent = D.takim || 'Luminous Robotik';
    el('kAd').textContent = D.ad;
    var r = el('kRol');
    r.textContent = D.rolAdi || 'Üye';
    r.className = 'rol-nisan ' + (LX.ROL_SINIF[D.rol] || 'rol-uye');
    el('linkPanel').hidden = D.rol === 'uye';
    el('selam').textContent = 'Merhaba ' + String(D.ad).split(' ')[0];
    document.title = 'Katılımım · ' + (D.takim || 'Luminous');

    var tz = LX.saatDilimi();
    if (tz && D.takimSaatDilimi && tz !== D.takimSaatDilimi) {
      el('tzNot').hidden = false;
      el('tzNot').innerHTML = 'Saatler senin saat dilimine göre gösteriliyor (<b>' + kacir(tz) +
        '</b>). Takımın saat dilimi <b>' + kacir(D.takimSaatDilimi) + '</b>.';
    }

    cizTakvim();
    cizOzet();
    cizMazeret();
    cizAyarlar();
  }

  /* ---------- Takvim ---------- */
  function cizTakvim() {
    if (!katSuzgec) {
      katSuzgec = LX.KatSuzgec(el('katSuzgec'), function () { if (takvim) takvim.ciz(); });
    }
    takvim = LX.Takvim(el('takvimKap'), D.tumCalismalar, {
      etkinlikler: D.sezon || [],
      suzgec: function (e) { return katSuzgec.acik(e); },
      tatiller: D.tatiller || [],
      sinif: function (c) {
        if (!c.gecti) return 'te-bekliyor';
        return { var: 'te-var', yok: 'te-yok', mazeretli: 'te-maz' }[c.durum] || '';
      },
      detay: function (c) {
        var e = c.gecti ? (LX.DURUM_ETIKET[c.durum] || LX.DURUM_ETIKET.bos) : null;
        return '<div class="takvim-detay-sat">' +
          '<b>' + kacir(LX.yerelSaat(c.basISO) + ' – ' + LX.yerelSaat(c.bitISO)) + '</b>' +
          '<span>' + kacir(c.baslik) + (c.aciklama ? ' · ' + kacir(c.aciklama) : '') + '</span>' +
          '<div class="sagda">' + mazeretNisan(c.mazeret) +
            (e ? '<span class="nisan ' + e.sinif + '">' + e.ad + '</span>'
               : '<span class="nisan ok-bekliyor">yaklaşan</span>') +
            (c.mazeretVerilebilir ? '<button class="btn btn-k btn-ana" data-mz="' + kacir(c.id) + '">Mazeret bildir</button>' : '') +
          '</div></div>';
      },
      detaySonrasi: function (det) {
        det.querySelectorAll('[data-mz]').forEach(function (b) {
          b.onclick = function () {
            document.querySelector('.sekme[data-b="mazeret"]').click();
            setTimeout(function () {
              var k = document.querySelector('[data-c="' + b.dataset.mz + '"]');
              if (k) { k.scrollIntoView({ behavior: 'smooth', block: 'center' }); k.querySelector('textarea').focus(); }
            }, 150);
          };
        });
      }
    });

    // Çalışmalar ve sezon takvimi tek listede, tarihe göre sıralı
    var karisik = D.yaklasan.map(function (c) {
      return { tur: 'calisma', sira: LX.yerelGun(c.basISO) + ' ' + LX.yerelSaat(c.basISO), v: c };
    }).concat((D.sezon || []).filter(function (e) { return !e.gecti; }).map(function (e) {
      return { tur: 'etkinlik', sira: e.baslangic + ' 00:00', v: e };
    })).sort(function (a, b) { return a.sira.localeCompare(b.sira); }).slice(0, 14);

    el('yaklasanListe').innerHTML = karisik.length
      ? '<div class="liste-kart">' + karisik.map(function (x) {
          if (x.tur === 'calisma') {
            var c = x.v;
            return '<div class="calisma-sat">' +
              '<div class="tarih"><b>' + kacir(LX.yerelTarih(c.basISO)) + '</b><span>' + kacir(c.baslik) +
                (c.aciklama ? ' · ' + kacir(c.aciklama) : '') + '</span></div>' +
              '<div class="saat">' + kacir(LX.yerelSaat(c.basISO) + ' – ' + LX.yerelSaat(c.bitISO)) + '</div>' +
              '<div class="sagda"><span class="nisan ok-bekliyor">çalışma</span>' + mazeretNisan(c.mazeret) +
                (c.mazeretVerilebilir ? '<span class="nisan ok-maz">mazeret bildirilebilir</span>' : '') +
              '</div></div>';
          }
          var e = x.v, kat = LX.kat(e.kategori);
          return '<div class="calisma-sat">' +
            '<div class="tarih"><b>' + kacir(LX.etkinlikTarih(e)) + '</b><span>' +
              (e.kilometre ? '★ ' : '') + kacir(e.baslik) + (e.aciklama ? ' · ' + kacir(e.aciklama) : '') + '</span></div>' +
            '<div class="saat">' + kacir(e.saat || '') + '</div>' +
            '<div class="sagda"><span class="etkinlik-rozet">takvim</span>' +
              '<span class="nisan ' + kat.sinif + '">' + kacir(kat.ad) + '</span></div></div>';
        }).join('') + '</div>'
      : bosDurum('📅', 'Planlanmış yaklaşan çalışma veya etkinlik yok.');

    el('programOzet').innerHTML = D.program.length
      ? D.program.map(function (p) {
          return '<span class="program-pul">' + kacir(LX.GUNLER[p.gun] + ' · ' + p.baslangic + '–' + p.bitis) + '</span>';
        }).join('')
      : '<span style="color:var(--soluk);font-size:13px">Program tanımlı değil.</span>';
  }

  function mazeretNisan(m) {
    if (!m) return '';
    var h = { bekliyor: ['ok-bekliyor', 'mazeret onayda'], onaylandi: ['ok-var', 'mazeret onaylandı'],
              reddedildi: ['ok-yok', 'mazeret reddedildi'] }[m.durum];
    return '<span class="nisan ' + h[0] + '" title="' + kacir(m.gerekce) + '">' + h[1] + '</span>';
  }

  /* ---------- Özet ---------- */
  function cizOzet() {
    var s = D.ist, y = LX.yuzdeler(s);
    el('ozetIst').innerHTML =
      ist('Katıldım', y.bos ? '—' : '%' + y.var, s.var + ' çalışma', true) +
      ist('Mazeretli', y.bos ? '—' : '%' + y.maz, s.mazeretli + ' çalışma', false, 'sari') +
      ist('Mazeretsiz gelmedim', y.bos ? '—' : '%' + y.yok, s.yok + ' çalışma', false, 'kirmizi') +
      ist('Toplam', s.toplam, 'gerçekleşen çalışma') +
      ist('Mazeretler hariç', s.oran === null ? '—' : '%' + s.oran, 'katılım oranı');

    var yorum = y.bos ? 'Henüz gerçekleşmiş bir çalışma yok.'
      : y.yok === 0 ? 'Mazeretsiz hiç kaçırmamışsın — harika.'
      : y.yok <= 15 ? 'İyi gidiyorsun.'
      : y.yok <= 35 ? 'Gelemediğin çalışmalar için mazeret bildirmeyi unutma.'
      : 'Mazeretsiz devamsızlığın yüksek. Gelemediğinde mutlaka mazeret bildir.';

    el('oranKutu').innerHTML =
      '<div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap">' +
        '<div style="font-size:38px;font-weight:700;letter-spacing:-.02em;color:#15803d">' + (y.bos ? '—' : '%' + y.var) + '</div>' +
        '<div style="color:var(--soluk);font-size:13.5px">' + kacir(yorum) + '</div></div>' +
      LX.yiginCubuk(y, 16) + LX.yiginAciklama(s, y) +
      '<div style="margin-top:12px;font-size:12.5px;color:var(--soluk);line-height:1.5">' +
        'Bar, gerçekleşen <b>' + s.toplam + '</b> çalışmanın tamamını gösterir. Mazeretli kısım devamsızlık sayılmaz; ' +
        'mazeretler hariç katılım oranın <b>' + (s.oran === null ? '—' : '%' + s.oran) + '</b>.</div>';

    el('gecmisListe').innerHTML = D.gecmis.length
      ? '<div class="liste-kart">' + D.gecmis.map(function (c) {
          var e = LX.DURUM_ETIKET[c.durum] || LX.DURUM_ETIKET.bos;
          return '<div class="calisma-sat">' +
            '<div class="tarih"><b>' + kacir(LX.yerelTarih(c.basISO)) + '</b><span>' + kacir(c.baslik) + '</span></div>' +
            '<div class="saat">' + kacir(LX.yerelSaat(c.basISO) + ' – ' + LX.yerelSaat(c.bitISO)) + '</div>' +
            '<div class="sagda">' + mazeretNisan(c.mazeret) + '<span class="nisan ' + e.sinif + '">' + e.ad + '</span></div></div>';
        }).join('') + '</div>'
      : bosDurum('🗓️', 'Henüz gerçekleşmiş çalışma yok.');
  }

  /* ---------- Mazeret ---------- */
  function cizMazeret() {
    var acik = D.tumCalismalar.filter(function (c) { return c.mazeretVerilebilir; })
      .sort(function (a, b) { return String(a.basISO).localeCompare(String(b.basISO)); });

    var s = el('sayacAcik');
    s.hidden = acik.length === 0; s.textContent = acik.length;

    el('mazeretAlan').innerHTML = acik.length
      ? acik.map(function (c) {
          return '<div class="kart" data-c="' + kacir(c.id) + '">' +
            '<div class="mazeret-ust"><b>' + kacir(LX.yerelTarih(c.basISO)) + '</b>' +
              '<span style="color:var(--soluk);font-size:13.5px">' + kacir(c.baslik + ' · ' +
                LX.yerelSaat(c.basISO) + '–' + LX.yerelSaat(c.bitISO)) + '</span>' +
              (c.gecti ? '' : '<span class="nisan ok-bekliyor">ileri tarihli</span>') +
              '<span class="ne-zaman">son bildirim: ' + kacir(LX.yerelZaman(c.mazeretSonISO)) +
                ' · ' + kacir(LX.kalanSure(c.mazeretSonISO)) + '</span></div>' +
            '<label class="alan" style="margin-top:6px">' +
              '<span>Mazeretin nedir? *</span>' +
              '<textarea data-g="1" maxlength="1000" placeholder="Örn: O gün doktor randevum var, gelemeyeceğim."></textarea>' +
              '<div class="yardim">En az 5 karakter. Gönderdikten sonra, karara bağlanmadıysa geri çekebilirsin.</div>' +
            '</label>' +
            '<div class="satir-dugme"><button class="btn btn-ana" data-gonder="1">Mazereti gönder</button></div></div>';
        }).join('')
      : bosDurum('📭', 'Şu anda mazeret bildirebileceğin bir çalışma yok. Takvime yeni çalışma eklendiğinde burada görünür.');

    el('mazeretAlan').querySelectorAll('[data-c]').forEach(function (k) {
      var btn = k.querySelector('[data-gonder]');
      btn.onclick = function () {
        var t = k.querySelector('[data-g]'), g = t.value.trim();
        if (g.length < 5) { bildir('Lütfen mazeretini biraz daha açıklayıcı yaz.', 'hata'); t.focus(); return; }
        btn.disabled = true; LX.yukleniyor(true, 'Gönderiliyor…');
        api('uye.mazeretBildir', { calismaId: k.dataset.c, gerekce: g })
          .then(function (r) { bildir(r.mesaj, 'iyi'); return yukle(); })
          .catch(function (e) { LX.yukleniyor(false); btn.disabled = false; bildir(e.message, 'hata'); });
      };
    });

    var hepsi = D.tumCalismalar.filter(function (c) { return c.mazeret; })
      .sort(function (a, b) { return String(b.basISO).localeCompare(String(a.basISO)); });

    el('mazeretGecmis').innerHTML = hepsi.length
      ? hepsi.map(function (c) {
          var d = c.mazeret;
          var h = { bekliyor: ['ok-bekliyor', 'Onay bekliyor'], onaylandi: ['ok-var', 'Onaylandı'],
                    reddedildi: ['ok-yok', 'Reddedildi'] }[d.durum];
          return '<div class="mazeret-kart' + (d.durum === 'bekliyor' ? ' bekliyor' : '') + '">' +
            '<div class="mazeret-ust"><b>' + kacir(LX.yerelTarih(c.basISO, true)) + '</b>' +
              '<span class="nisan ' + h[0] + '">' + h[1] + '</span>' +
              '<span class="ne-zaman">' + kacir(d.gonderim) + '</span></div>' +
            '<div class="mazeret-metin">' + kacir(d.gerekce) + '</div>' +
            (c.geriCekilebilir ? '<div class="mazeret-islem"><button class="btn btn-k" data-geri="' + kacir(d.id) + '">Geri çek</button></div>' : '') +
            '</div>';
        }).join('')
      : bosDurum('📝', 'Henüz mazeret bildirmemişsin.');

    el('mazeretGecmis').querySelectorAll('[data-geri]').forEach(function (b) {
      b.onclick = function () {
        LX.onayla('Mazereti geri çek', 'Bu mazeret silinecek. İstersen sonra yeniden bildirebilirsin.')
          .then(function (ok) {
            if (!ok) return;
            LX.yukleniyor(true, 'Geri çekiliyor…');
            api('uye.mazeretGeriCek', { mazeretId: b.dataset.geri })
              .then(function (r) { bildir(r.mesaj, 'iyi'); return yukle(); })
              .catch(function (e) { LX.yukleniyor(false); bildir(e.message, 'hata'); });
          });
      };
    });
  }

  /* ---------- E-posta ---------- */
  function bagEposta() {
    el('formEposta').onsubmit = function (ev) {
      ev.preventDefault();
      var b = el('epBtn'), yeni = el('epAdres').value.trim();
      if (yeni === (D.eposta || '')) { bildir('E-posta zaten bu.', 'bilgi'); return; }
      b.disabled = true;
      api('hesap.eposta', { eposta: yeni })
        .then(function (r) { D.eposta = r.eposta; bildir(r.mesaj, 'iyi'); cizAyarlar(); })
        .catch(function (e) { bildir(e.message, 'hata'); })
        .then(function () { b.disabled = false; });
    };
  }

  /* ---------- Ayarlar ---------- */
  function cizAyarlar() {
    var tz = LX.saatDilimi();
    el('epAdres').value = D.eposta || '';
    el('hesapBilgi').innerHTML = '<div class="tablo-sar"><table><tbody>' +
      sat('Ad soyad', D.ad) + sat('Görev', D.rolAdi || 'Üye') +
      sat('Kullanıcı adı', D.kullanici_adi || '—') +
      sat('E-posta', D.eposta || '—') +
      sat('Gerçekleşen çalışma', D.ist.toplam + ' çalışma') +
      sat('Saatler', 'Senin saat dilimine göre' + (tz ? ' (' + tz + ')' : '')) +
      '</tbody></table></div>';
  }
  function sat(e, d) {
    return '<tr><td style="color:var(--soluk);width:220px">' + kacir(e) + '</td><td style="font-weight:600">' + kacir(d) + '</td></tr>';
  }

  bagEposta();
  el('formSifre').onsubmit = function (ev) {
    ev.preventDefault();
    var eski = el('sfEski').value, yeni = el('sfYeni').value, yeni2 = el('sfYeni2').value;
    if (yeni !== yeni2) { bildir('Yeni şifreler aynı değil.', 'hata'); el('sfYeni2').focus(); return; }
    if (yeni.length < 4) { bildir('Yeni şifre en az 4 karakter olmalı.', 'hata'); el('sfYeni').focus(); return; }
    var b = el('sfBtn'); b.disabled = true; b.textContent = 'Değiştiriliyor…';
    api('uye.sifreDegistir', { eskiSifre: eski, yeniSifre: yeni })
      .then(function (r) { bildir(r.mesaj, 'iyi'); ['sfEski', 'sfYeni', 'sfYeni2'].forEach(function (i) { el(i).value = ''; }); })
      .catch(function (e) { bildir(e.message, 'hata'); })
      .then(function () { b.disabled = false; b.textContent = 'Şifreyi değiştir'; });
  };

  /* ---------- Yardımcı ---------- */
  function ist(etiket, deger, alt, vurgu, renk) {
    return '<div class="ist' + (vurgu ? ' vurgu' : '') + (renk ? ' ' + renk : '') + '">' +
      '<div class="etiket">' + kacir(etiket) + '</div><div class="deger">' + kacir(deger) + '</div>' +
      '<div class="alt">' + kacir(alt || '') + '</div></div>';
  }
  function bosDurum(i, m) {
    return '<div class="kart"><div class="bos-durum"><div class="ikon">' + i + '</div><p>' + kacir(m) + '</p></div></div>';
  }

  yukle();
})();
