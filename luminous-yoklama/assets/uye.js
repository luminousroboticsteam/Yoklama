/* =========================================================
   ÜYE PANELİ
   ========================================================= */
(function () {
  'use strict';
  var el = LX.el, api = LX.api, kacir = LX.kacir, bildir = LX.bildir;
  var oturum = LX.Oturum.gerek(['uye']);
  if (!oturum) return;
  var D = null;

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
    el('selam').textContent = 'Merhaba ' + D.ad.split(' ')[0];
    document.title = 'Katılımım · ' + (D.takim || 'Luminous');
    el('pencereBilgi').textContent =
      'Mazeretini çalışma bitiminden en geç ' + D.pencereSaat + ' saat sonrasına kadar bildirebilirsin. Süre dolunca bildirim kapanır.';

    cizOzet();
    cizMazeret();
    cizTakvim();
  }

  /* ---------- Özet ---------- */
  function cizOzet() {
    var s = D.ist;
    var y = LX.yuzdeler(s);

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
        '<div style="font-size:38px;font-weight:700;letter-spacing:-.02em;color:#15803d">' +
          (y.bos ? '—' : '%' + y.var) + '</div>' +
        '<div style="color:var(--soluk);font-size:13.5px">' + kacir(yorum) + '</div></div>' +
      LX.yiginCubuk(y, 16) +
      LX.yiginAciklama(s, y) +
      '<div style="margin-top:12px;font-size:12.5px;color:var(--soluk);line-height:1.5">' +
        'Bar, gerçekleşen <b>' + s.toplam + '</b> çalışmanın tamamını gösterir. ' +
        'Mazeretli kısım (sarı) devamsızlık sayılmaz; mazeretler hariç katılım oranın <b>' +
        (s.oran === null ? '—' : '%' + s.oran) + '</b>.</div>';

    el('gecmisListe').innerHTML = D.gecmis.length
      ? '<div class="liste-kart">' + D.gecmis.map(function (c) {
          var e = LX.DURUM_ETIKET[c.durum] || LX.DURUM_ETIKET.bos;
          return '<div class="calisma-sat">' +
            '<div class="tarih"><b>' + kacir(LX.tarihYaz(c.tarih)) + '</b><span>' + kacir(c.baslik) + '</span></div>' +
            '<div class="saat">' + kacir(c.baslangic + ' – ' + c.bitis) + '</div>' +
            '<div class="sagda">' + mazeretNisan(c.mazeret) +
              '<span class="nisan ' + e.sinif + '">' + e.ad + '</span></div></div>';
        }).join('') + '</div>'
      : bosDurum('🗓️', 'Henüz gerçekleşmiş çalışma yok.');
  }

  function mazeretNisan(m) {
    if (!m) return '';
    var h = { bekliyor: ['ok-bekliyor', 'mazeret onay bekliyor'], onaylandi: ['ok-var', 'mazeret onaylandı'], reddedildi: ['ok-yok', 'mazeret reddedildi'] }[m.durum];
    return '<span class="nisan ' + h[0] + '" title="' + kacir(m.gerekce) + '">' + h[1] + '</span>';
  }

  /* ---------- Mazeret ---------- */
  function cizMazeret() {
    var acik = D.gecmis.concat(D.yaklasan).filter(function (c) { return c.mazeretVerilebilir; })
      .sort(function (a, b) { return (a.tarih + a.baslangic).localeCompare(b.tarih + b.baslangic); });

    var s = el('sayacAcik');
    s.hidden = acik.length === 0; s.textContent = acik.length;

    el('mazeretAlan').innerHTML = acik.length
      ? acik.map(function (c) {
          return '<div class="kart" data-c="' + kacir(c.id) + '">' +
            '<div class="mazeret-ust"><b>' + kacir(LX.tarihYaz(c.tarih)) + '</b>' +
              '<span style="color:var(--soluk);font-size:13.5px">' + kacir(c.baslik + ' · ' + c.baslangic + '–' + c.bitis) + '</span>' +
              '<span class="ne-zaman">son bildirim: ' + kacir(c.mazeretSonTarih) + '</span></div>' +
            '<label class="alan" style="margin-top:6px">' +
              '<span>Mazeretin nedir? *</span>' +
              '<textarea data-g="1" maxlength="1000" placeholder="Örn: Okulda deneme sınavım olduğu için gelemedim."></textarea>' +
              '<div class="yardim">En az 5 karakter. Gönderdikten sonra değiştirilemez.</div>' +
            '</label>' +
            '<div class="satir-dugme"><button class="btn btn-ana" data-gonder="1">Mazereti gönder</button></div>' +
          '</div>';
        }).join('')
      : bosDurum('📭', 'Şu anda mazeret bildirebileceğin bir çalışma yok. Süresi açık bir çalışma olduğunda burada görünür.');

    el('mazeretAlan').querySelectorAll('[data-c]').forEach(function (k) {
      var btn = k.querySelector('[data-gonder]');
      btn.onclick = function () {
        var t = k.querySelector('[data-g]');
        var g = t.value.trim();
        if (g.length < 5) { bildir('Lütfen mazeretini biraz daha açıklayıcı yaz.', 'hata'); t.focus(); return; }
        btn.disabled = true; LX.yukleniyor(true, 'Gönderiliyor…');
        api('uye.mazeretBildir', { calismaId: k.dataset.c, gerekce: g })
          .then(function (r) { bildir(r.mesaj, 'iyi'); return yukle(); })
          .catch(function (e) { LX.yukleniyor(false); btn.disabled = false; bildir(e.message, 'hata'); });
      };
    });

    var hepsi = D.gecmis.concat(D.yaklasan).filter(function (c) { return c.mazeret; })
      .sort(function (a, b) { return (b.tarih).localeCompare(a.tarih); });

    el('mazeretGecmis').innerHTML = hepsi.length
      ? hepsi.map(function (c) {
          var d = c.mazeret;
          var h = { bekliyor: ['ok-bekliyor', 'Onay bekliyor'], onaylandi: ['ok-var', 'Onaylandı'], reddedildi: ['ok-yok', 'Reddedildi'] }[d.durum];
          return '<div class="mazeret-kart' + (d.durum === 'bekliyor' ? ' bekliyor' : '') + '">' +
            '<div class="mazeret-ust"><b>' + kacir(LX.tarihYaz(c.tarih, true)) + '</b>' +
              '<span class="nisan ' + h[0] + '">' + h[1] + '</span>' +
              '<span class="ne-zaman">' + kacir(d.gonderim) + '</span></div>' +
            '<div class="mazeret-metin">' + kacir(d.gerekce) + '</div></div>';
        }).join('')
      : bosDurum('📝', 'Henüz mazeret bildirmemişsin.');
  }

  /* ---------- Takvim ---------- */
  function cizTakvim() {
    el('programOzet').innerHTML = D.program.length
      ? D.program.map(function (p) {
          return '<span class="program-pul">' + kacir(LX.GUNLER[p.gun] + ' · ' + p.baslangic + '–' + p.bitis) + '</span>';
        }).join('')
      : '<span style="color:var(--soluk);font-size:13px">Program tanımlı değil.</span>';

    el('yaklasanListe').innerHTML = D.yaklasan.length
      ? '<div class="liste-kart">' + D.yaklasan.map(function (c) {
          return '<div class="calisma-sat">' +
            '<div class="tarih"><b>' + kacir(LX.tarihYaz(c.tarih)) + '</b><span>' + kacir(c.baslik) +
              (c.aciklama ? ' · ' + kacir(c.aciklama) : '') + '</span></div>' +
            '<div class="saat">' + kacir(c.baslangic + ' – ' + c.bitis) + '</div>' +
            '<div class="sagda">' + mazeretNisan(c.mazeret) +
              (c.mazeretVerilebilir ? '<span class="nisan ok-bekliyor">mazeret bildirilebilir</span>' : '') +
            '</div></div>';
        }).join('') + '</div>'
      : bosDurum('📅', 'Planlanmış yaklaşan çalışma yok.');
  }

  /* ---------- Yardımcı ---------- */
  function ist(etiket, deger, alt, vurgu, renk) {
    return '<div class="ist' + (vurgu ? ' vurgu' : '') + (renk ? ' ' + renk : '') + '">' +
      '<div class="etiket">' + kacir(etiket) + '</div>' +
      '<div class="deger">' + kacir(deger) + '</div><div class="alt">' + kacir(alt || '') + '</div></div>';
  }
  function bosDurum(ikon, metin) {
    return '<div class="kart"><div class="bos-durum"><div class="ikon">' + ikon + '</div><p>' + kacir(metin) + '</p></div></div>';
  }

  yukle();
})();
