// Destek hattı: kullanıcının (hat/) ve yöneticinin (yonetici/) yazışma ekranı. Hangisi olduğunu body'deki data-taraf söyler.
import { ayarli, girisli, profilim, konularim, gelenler, mesajlar, konuAc, mesajYaz, okudum, konuDurumu, fotoYukle, fotoAl } from './arka.js?v=10';

const YON = document.body.dataset.taraf === 'yonetici';
const BASLIK = document.title;
const EN_BUYUK_KENAR = 1600;
const ARALIK = 10_000; // açık sayfada yeni mesaj yoklaması

const bul = (s) => document.querySelector(s);
const hepsi = (s) => [...document.querySelectorAll(s)];

const HATA_SOZU = {
  ag: 'Sunucuya ulaşılamadı. İnternetini kontrol et, sonra yeniden dene.',
  'cok-istek': 'Kısa sürede çok şey gönderdin. Biraz sonra yeniden dene.',
  engelli: 'Hesabın durdurulduğu için yazamazsın.',
  'yetki-yok': 'Bunun için yetkin yok.',
  'konu-yok': 'Bu yazışma bulunamadı.',
  gecersiz: 'Bu mesaj gönderilemedi. Biraz kısaltıp yeniden dene.',
  ayarsiz: 'Destek hattı henüz açık değil.',
  foto: 'Bu fotoğraf açılamadı. Başka bir fotoğraf dene.',
};
const hataSozu = (e) => HATA_SOZU[e && e.kod] || 'Bir şey ters gitti. Biraz sonra yeniden dene.';

function hata(secici, yazi) {
  const e = bul(secici);
  e.hidden = !yazi;
  e.textContent = yazi || '';
}

function goster(hal) {
  for (const b of hepsi('[data-hal]')) b.hidden = b.dataset.hal !== hal;
}

/** Oturum bitmişse ya da hesap durdurulmuşsa ekranı ona göre değiştirir; değiştirdiyse true döner. */
function kapiyaMi(e) {
  if (e.kod === 'oturum-yok') goster('kapi');
  else if (e.kod === 'engelli') goster('yetkisiz');
  else return false;
  return true;
}

function el(ad, sinif, yazi) {
  const e = document.createElement(ad);
  if (sinif) e.className = sinif;
  if (yazi !== undefined) e.textContent = yazi;
  return e;
}

function zamanYaz(iso) {
  const t = new Date(iso), simdi = new Date();
  const saat = t.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  if (t.toDateString() === simdi.toDateString()) return saat;
  const gun = { day: 'numeric', month: 'short' };
  if (t.getFullYear() !== simdi.getFullYear()) gun.year = 'numeric';
  return t.toLocaleDateString('tr-TR', gun) + ' ' + saat;
}

// ------------------------------------------------------------------ fotoğraf seçme: küçültülür, yeniden çizildiği için konum bilgisi de silinir

async function kucult(dosya) {
  const adres = URL.createObjectURL(dosya);
  try {
    const r = new Image();
    r.src = adres;
    await r.decode();
    const oran = Math.min(1, EN_BUYUK_KENAR / Math.max(r.naturalWidth, r.naturalHeight));
    const t = document.createElement('canvas');
    t.width = Math.max(1, Math.round(r.naturalWidth * oran));
    t.height = Math.max(1, Math.round(r.naturalHeight * oran));
    const c = t.getContext('2d');
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, t.width, t.height);
    c.drawImage(r, 0, 0, t.width, t.height);
    const jpeg = await new Promise((tamam) => t.toBlob(tamam, 'image/jpeg', 0.82));
    if (!jpeg) throw new Error('çevrilemedi');
    return jpeg;
  } catch {
    throw Object.assign(new Error('foto'), { kod: 'foto' });
  } finally {
    URL.revokeObjectURL(adres);
  }
}

/** Bir formun fotoğraf alanı. `yukle()` fotoğrafı bir kez yükler; gönderme yarıda kalırsa ikinci kez yüklemez. */
function fotoAlani(k) {
  let jpeg = null, yol = null, adres = null;
  const girdi = bul(`#${k}-foto`), kutu = bul(`#${k}-foto-ek`), resim = bul(`#${k}-foto-resim`);
  const temizle = () => {
    jpeg = yol = null;
    if (adres) URL.revokeObjectURL(adres);
    adres = null;
    resim.removeAttribute('src');
    kutu.hidden = true;
    girdi.value = '';
  };
  girdi.addEventListener('change', async () => {
    const d = girdi.files[0];
    if (!d) return;
    hata(`#${k}-hata`, '');
    try {
      const yeni = await kucult(d);
      temizle();
      jpeg = yeni;
      adres = URL.createObjectURL(jpeg);
      resim.src = adres;
      kutu.hidden = false;
    } catch (e) {
      girdi.value = '';
      hata(`#${k}-hata`, hataSozu(e));
    }
  });
  bul(`#${k}-foto-sil`).addEventListener('click', temizle);
  return {
    temizle,
    var: () => jpeg !== null,
    yukle: async () => (jpeg ? (yol ||= await fotoYukle(jpeg)) : null),
  };
}

// ------------------------------------------------------------------ durum

let konular = [];
let acik = null; // { id, son, taslak }
let suz = 'acik';
let listeOzu = '';
const yazFoto = fotoAlani('yaz');
const yeniFoto = YON ? null : fotoAlani('yeni');

const konuBul = (id) => konular.find((k) => k.id === id);

// ------------------------------------------------------------------ konu listesi

async function listeyiAl() {
  konular = YON ? await gelenler() : await konularim();
  listeyiCiz();
}

function listeyiCiz() {
  const sayi = konular.filter((k) => k.okunmamis && k.id !== acik?.id).length;
  document.title = (sayi ? `(${sayi}) ` : '') + BASLIK;
  const gorunen = YON ? konular.filter((k) => k.durum === suz) : konular;
  const oz = JSON.stringify([suz, acik?.id, gorunen, new Date().toDateString()]);
  if (oz === listeOzu) return;
  listeOzu = oz;
  const ul = bul('#konu-listesi');
  const odak = document.activeElement?.closest?.('#konu-listesi a')?.hash;
  ul.replaceChildren(
    ...gorunen.map((k) => {
      const a = el('a', 'konu-satiri');
      a.href = '#k=' + k.id;
      if (k.id === acik?.id) a.setAttribute('aria-current', 'true');
      const yeni = k.okunmamis && k.id !== acik?.id;
      if (yeni) a.classList.add('okunmamis');
      const ust = el('span', 'sira');
      ust.append(el('b', '', YON ? k.ad || k.eposta : k.baslik), el('time', '', zamanYaz(k.son_mesaj)));
      a.append(ust);
      if (YON) a.append(el('span', 'konu-adi', k.baslik));
      const alt = el('span', 'sira');
      const benim = k.son_yazan_yonetici === YON;
      alt.append(el('span', 'ozet', (benim ? 'Sen: ' : '') + k.ozet));
      if (yeni) alt.append(el('span', 'nokta-yeni', 'Yeni'));
      else if (!YON && k.durum === 'kapali') alt.append(el('span', 'kapali-yazi', 'Kapandı'));
      a.append(alt);
      const li = el('li');
      li.append(a);
      return li;
    }),
  );
  if (odak) ul.querySelector(`a[href="${odak}"]`)?.focus();
  const bos = bul('#liste-bos');
  bos.hidden = gorunen.length > 0;
  bos.textContent = YON ? (suz === 'acik' ? 'Açık yazışma yok.' : 'Kapatılmış yazışma yok.') : 'Henüz bir konun yok.';
  for (const d of hepsi('[data-suz]')) {
    d.setAttribute('aria-pressed', String(d.dataset.suz === suz));
    const n = konular.filter((k) => k.durum === d.dataset.suz).length;
    d.textContent = (d.dataset.suz === 'acik' ? 'Açık' : 'Kapalı') + (n ? ` ${n}` : '');
  }
}

// ------------------------------------------------------------------ açık konu

function ustuCiz() {
  const k = konuBul(acik.id);
  if (!k) return;
  bul('#konu-baslik').textContent = k.baslik;
  bul('#konu-alt').textContent = YON
    ? [k.ad, k.eposta, k.kullanici_durum === 'engelli' ? 'hesabı durdurulmuş' : ''].filter(Boolean).join(' · ')
    : k.durum === 'kapali' ? 'Kapandı. Yazarsan yeniden açılır.' : 'Cevap bu sayfaya gelir.';
  if (YON) bul('#konu-durum').textContent = k.durum === 'acik' ? 'Konuyu kapat' : 'Yeniden aç';
}

/** Yöneticinin yazdığı https adreslerini tıklanır yapar. Kullanıcının yazdıkları düz yazı kalır. */
function metinKoy(p, m) {
  if (!m.yonetici) {
    p.textContent = m.metin;
    return;
  }
  for (const parca of m.metin.split(/(https:\/\/[^\s<>"']*[^\s<>"'.,;:!?)])/)) {
    if (parca.startsWith('https://') && URL.canParse(parca)) {
      const a = el('a', '', parca);
      a.href = parca;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      p.append(a);
    } else p.append(parca);
  }
}

function fotoKoy(li, yol) {
  const d = el('button', 'mesaj-foto', 'Fotoğraf yükleniyor…');
  d.type = 'button';
  let yuklendi = false;
  const getir = async () => {
    d.disabled = true;
    d.textContent = 'Fotoğraf yükleniyor…';
    try {
      const adres = URL.createObjectURL(await fotoAl(yol));
      const r = el('img');
      r.alt = 'Gönderilen fotoğraf';
      r.src = adres;
      await r.decode();
      const alan = bul('#mesaj-alani');
      const altta = alan.scrollHeight - alan.scrollTop - alan.clientHeight < 120;
      d.replaceChildren(r);
      d.setAttribute('aria-label', 'Fotoğrafı büyüt');
      yuklendi = true;
      if (altta) alan.scrollTop = alan.scrollHeight;
    } catch {
      d.textContent = 'Fotoğraf yüklenemedi. Yeniden dene.';
    }
    d.disabled = false;
  };
  d.addEventListener('click', () => {
    if (!yuklendi) {
      getir();
      return;
    }
    const buyuk = d.classList.toggle('buyuk');
    d.setAttribute('aria-label', buyuk ? 'Fotoğrafı küçült' : 'Fotoğrafı büyüt');
  });
  li.append(d);
  getir();
}

function mesajEkle(m) {
  const benim = m.yonetici === YON;
  const li = el('li', benim ? 'mesaj benim' : 'mesaj');
  const k = konuBul(acik.id);
  const kim = benim ? 'Sen' : m.yonetici ? 'Destek ekibi' : k?.ad || 'Kullanıcı';
  const ust = el('span', 'mesaj-ust', kim + ' · ');
  const t = el('time', '', zamanYaz(m.zaman));
  t.dateTime = m.zaman;
  ust.append(t);
  li.append(ust);
  if (m.metin) {
    const p = el('p');
    metinKoy(p, m);
    li.append(p);
  }
  if (m.foto) fotoKoy(li, m.foto);
  bul('#mesajlar').append(li);
}

/** Açık konunun yeni mesajlarını getirir; `indir` verilirse en alta iner. */
async function mesajlariAl(indir) {
  const a = acik;
  const yeniler = await mesajlar(a.id, a.son);
  if (acik !== a) return;
  const gelen = yeniler.filter((m) => m.id > a.son); // aynı anda iki yoklama olduysa ikinci kez eklenmez
  if (gelen.length) {
    const alan = bul('#mesaj-alani');
    const altta = alan.scrollHeight - alan.scrollTop - alan.clientHeight < 120;
    for (const m of gelen) mesajEkle(m);
    a.son = gelen[gelen.length - 1].id;
    if (indir || altta) alan.scrollTop = alan.scrollHeight;
  }
  const k = konuBul(a.id);
  if (a.son && document.visibilityState === 'visible' && (k?.okunmamis || gelen.some((m) => m.yonetici !== YON))) {
    await okudum(a.id, a.son, YON);
    if (k) k.okunmamis = false;
    listeyiCiz();
  }
}

const taslaklar = new Map(); // yarım kalan yazılar, konu konu

function panoGoster(ad) {
  for (const p of hepsi('[data-pano]')) p.hidden = p.dataset.pano !== ad;
  bul('#yazisma').dataset.gorunum = ad === 'bos' ? 'liste' : ad;
}

async function konuyuAc(id) {
  if (acik?.id === id) return;
  konudanCik();
  const a = (acik = { id, son: 0, istemci: null });
  bul('#mesajlar').replaceChildren();
  hata('#yaz-hata', '');
  yazFoto.temizle();
  bul('#yaz-metin').value = taslaklar.get(id) || '';
  boyla();
  panoGoster('konu');
  try {
    if (!konuBul(id)) await listeyiAl();
    if (acik !== a) return;
    if (!konuBul(id)) {
      location.replace('#');
      return;
    }
    if (YON && konuBul(id).durum !== suz) suz = konuBul(id).durum;
    ustuCiz();
    listeyiCiz();
    bul('#konu-baslik').focus({ preventScroll: true });
    await mesajlariAl(true);
  } catch (e) {
    if (acik === a && !kapiyaMi(e)) hata('#yaz-hata', hataSozu(e));
  }
}

function konudanCik() {
  if (acik) {
    const y = bul('#yaz-metin').value;
    if (y.trim()) taslaklar.set(acik.id, y);
    else taslaklar.delete(acik.id);
  }
  acik = null;
}

// ------------------------------------------------------------------ gönderme

/** Gönderir. Aynı yazı yeniden denenirse aynı istemci numarası gider, mesaj iki kez eklenmez. */
async function gonder(dugme, hataYeri, is) {
  dugme.disabled = true;
  hata(hataYeri, '');
  try {
    await is();
    return true;
  } catch (e) {
    if (!kapiyaMi(e)) hata(hataYeri, hataSozu(e));
    return false;
  } finally {
    dugme.disabled = false;
  }
}

function boyla() {
  const t = bul('#yaz-metin');
  t.style.height = 'auto';
  t.style.height = Math.min(t.scrollHeight + 3, 160) + 'px';
}
bul('#yaz-metin').addEventListener('input', () => {
  if (acik) acik.istemci = null;
  boyla();
});
bul('#yaz-metin').addEventListener('keydown', (o) => {
  if (o.key === 'Enter' && (o.ctrlKey || o.metaKey)) bul('#yaz-form').requestSubmit();
});

bul('#yaz-form').addEventListener('submit', async (o) => {
  o.preventDefault();
  const a = acik, alan = bul('#yaz-metin'), dugme = bul('#yaz-gonder');
  const metin = alan.value.trim();
  if (!a || dugme.disabled) return;
  if (!metin && !yazFoto.var()) {
    alan.focus();
    return;
  }
  alan.readOnly = true;
  await gonder(dugme, '#yaz-hata', async () => {
    const foto = await yazFoto.yukle();
    a.istemci ||= crypto.randomUUID();
    await mesajYaz({ konu: a.id, metin, foto, istemci: a.istemci, yonetici: YON });
    a.istemci = null;
    if (acik !== a) {
      taslaklar.delete(a.id);
      return;
    }
    alan.value = '';
    yazFoto.temizle();
    boyla();
    // Mesaj gitti; ekranı tazeleme başarısız olursa bir sonraki yoklama getirir
    await Promise.all([mesajlariAl(true), listeyiAl()]).catch(() => {});
    if (acik === a) ustuCiz();
  });
  alan.readOnly = false;
});

if (YON) {
  for (const d of hepsi('[data-suz]')) {
    d.addEventListener('click', () => {
      suz = d.dataset.suz;
      listeyiCiz();
    });
  }
  bul('#konu-durum').addEventListener('click', () => {
    const k = acik && konuBul(acik.id);
    if (!k) return;
    gonder(bul('#konu-durum'), '#yaz-hata', async () => {
      await konuDurumu(k.id, k.durum === 'acik' ? 'kapali' : 'acik');
      await listeyiAl();
      if (!acik) return;
      suz = konuBul(acik.id)?.durum || suz;
      ustuCiz();
      listeyiCiz();
    });
  });
} else {
  let istemci = null;
  const baslik = bul('#yeni-konu'), metin = bul('#yeni-metin');
  for (const a of [baslik, metin]) a.addEventListener('input', () => (istemci = null));
  bul('#yeni-form').addEventListener('submit', async (o) => {
    o.preventDefault();
    const dugme = bul('#yeni-gonder');
    if (dugme.disabled) return;
    const kotuB = !baslik.value.trim(), kotuM = !metin.value.trim() && !yeniFoto.var();
    for (const [a, kotu] of [[baslik, kotuB], [metin, kotuM]]) {
      if (kotu) a.setAttribute('aria-invalid', 'true');
      else a.removeAttribute('aria-invalid');
    }
    if (kotuB || kotuM) {
      hata('#yeni-hata', kotuB ? 'Konuyu birkaç kelimeyle yaz.' : 'Sorununu yaz ya da fotoğraf ekle.');
      (kotuB ? baslik : metin).focus();
      return;
    }
    dugme.textContent = 'Gönderiliyor…';
    let id;
    const oldu = await gonder(dugme, '#yeni-hata', async () => {
      const foto = await yeniFoto.yukle();
      istemci ||= crypto.randomUUID();
      id = await konuAc({ baslik: baslik.value.trim(), metin: metin.value.trim(), foto, istemci });
    });
    dugme.textContent = 'Gönder';
    if (!oldu) return;
    istemci = null;
    bul('#yeni-form').reset();
    yeniFoto.temizle();
    location.replace('#k=' + id);
  });
}

// ------------------------------------------------------------------ gezinme: adresin # kısmı hangi ekranın açık olduğunu söyler

function yonlen() {
  if (bul('#yazisma').hidden) return;
  const k = /^#k=([0-9a-f-]{36})$/.exec(location.hash);
  if (k) {
    konuyuAc(k[1]);
    return;
  }
  konudanCik();
  if (!YON && (location.hash === '#yeni' || konular.length === 0)) {
    panoGoster('yeni');
    bul('#yazisma').classList.toggle('ilk', konular.length === 0);
    bul('#yeni-baslik').focus({ preventScroll: true });
  } else panoGoster('bos');
  listeyiCiz();
}
window.addEventListener('hashchange', yonlen);

let yokluyor = false;
async function yokla() {
  if (yokluyor || document.visibilityState !== 'visible' || bul('#yazisma').hidden) return;
  yokluyor = true;
  try {
    await listeyiAl();
    if (acik) {
      ustuCiz();
      await mesajlariAl(false);
    }
  } catch (e) {
    kapiyaMi(e); // geçici ağ sorunları sessizce geçilir, sonraki yoklama dener
  } finally {
    yokluyor = false;
  }
}
setInterval(yokla, ARALIK);
document.addEventListener('visibilitychange', yokla);

async function basla() {
  if (!ayarli() || !girisli()) {
    goster('kapi');
    return;
  }
  goster('yukleniyor');
  try {
    const p = await profilim();
    if (p.durum !== 'etkin' || (YON && p.rol !== 'yonetici')) {
      goster('yetkisiz');
      return;
    }
    await listeyiAl();
  } catch (e) {
    if (!kapiyaMi(e)) {
      bul('#hata-yazi').textContent = hataSozu(e);
      goster('hata');
    }
    return;
  }
  goster('yazisma');
  yonlen();
}
bul('#yeniden').addEventListener('click', basla);
basla();
