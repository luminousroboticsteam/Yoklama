/*
 * Üye kaydı. Hem giriş ekranına gömülü hâlde (index.html) hem de
 * tek başına sayfa olarak (kayit.html) çalışır: hangi kutular varsa onları bağlar.
 */
(function () {
  'use strict';
  var api = LX.api, el = LX.el;
  if (!el('formKayit')) return;

  var gomulu = !!el('girisBolum');     // giriş ekranının içinde miyiz?

  function hata(m) {
    var k = el('hataKayit') || el('hataKutu');
    k.textContent = m; k.hidden = false;
    k.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function hatayiTemizle() {
    var k = el('hataKayit') || el('hataKutu');
    if (k) { k.textContent = ''; k.hidden = true; }
  }
  function goster(kayitta) {
    if (gomulu) el('girisBolum').hidden = kayitta;
    el('kayitBolum').hidden = !kayitta;
    hatayiTemizle();
    if (kayitta) {
      el('kayitBolum').scrollIntoView({ behavior: 'smooth', block: 'start' });
      var ilk = el('kKod'); if (ilk) ilk.focus();
    }
  }

  if (!LX.CFG || !LX.CFG.API_URL) {
    if (!gomulu) { el('kurulumUyari').hidden = false; el('formKayit').hidden = true; }
    return;
  }

  api('kayit.durum', {}).then(function (d) {
    if (d.takim && el('takimAdi')) {
      el('takimAdi').textContent = d.takim;
      if (!gomulu) document.title = 'Üye kaydı · ' + d.takim;
    }
    var acik = d.acik && d.kodVar;
    if (gomulu) {
      el('kayitLinkSatir').hidden = !acik;
      if (acik && location.hash === '#kayit') goster(true);
    } else if (!acik) {
      el('kapaliKutu').hidden = false;
      el('formKayit').hidden = true;
    }
  }).catch(function () { /* giriş ekranı kaydı olmadan da çalışır */ });

  if (el('kayitAcBtn')) el('kayitAcBtn').onclick = function () { goster(true); };
  if (el('kGeri')) el('kGeri').onclick = function (ev) { ev.preventDefault(); goster(false); };
  if (el('kGirise')) el('kGirise').onclick = function () { location.reload(); };

  el('formKayit').onsubmit = function (ev) {
    ev.preventDefault();
    hatayiTemizle();
    var s1 = el('kSifre').value, s2 = el('kSifre2').value;
    if (s1 !== s2) { hata('İki şifre birbirini tutmuyor.'); return; }
    if (s1.length < 6) { hata('Şifre en az 6 karakter olmalı.'); return; }

    var b = el('kBtn'); b.disabled = true; b.textContent = 'Oluşturuluyor…';
    api('kayit.ol', {
      kod: el('kKod').value.trim(),
      ad: el('kAd').value.trim(),
      soyad: el('kSoyad').value.trim(),
      kullaniciAdi: el('kKa').value.trim().toLowerCase(),
      sifre: s1,
      eposta: el('kEposta').value.trim()
    }).then(function (r) {
      el('formKayit').hidden = true;
      el('yeniKa').textContent = r.kullaniciAdi;
      el('basariKutu').hidden = false;
    }).catch(function (e) {
      hata(e.message);
      b.disabled = false; b.textContent = 'Hesabımı oluştur';
    });
  };
})();
