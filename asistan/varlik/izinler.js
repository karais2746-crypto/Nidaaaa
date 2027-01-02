// Yönetici paneli · İzin ve Yetkiler: depodan kurulan uygulamalara verilecek izinlerin seçimi.
import { ayarli, girisli, profilim, izinSecimi, izinSecimiYaz } from './arka.js?v=12';
import { GRUPLAR, IZINLER, YOL_ADI, VARSAYILAN, secilebilir } from './izin-listesi.js?v=12';

const bul = (s) => document.querySelector(s);
const hepsi = (s) => [...document.querySelectorAll(s)];
const HATA_SOZU = {
  ag: 'Sunucuya ulaşılamadı. İnternetini kontrol et, sonra yeniden dene.',
  'cok-istek': 'Çok fazla deneme yapıldı. Birkaç dakika sonra yeniden dene.',
  'yetki-yok': 'Bunun için yetkin yok.',
  gecersiz: 'Seçim kaydedilemedi. Sayfayı yenileyip yeniden dene.',
};
const hataSozu = (e) => HATA_SOZU[e && e.kod] || 'Bir şey ters gitti. Biraz sonra yeniden dene.';
const SECILEBILEN = IZINLER.filter(secilebilir);

let secili = new Set(VARSAYILAN); // ekrandaki
let kayitli = null; // sunucudaki (Set) ya da hiç kaydedilmediyse null
let kaynak = 'hepsi'; // hepsi | liste | microg
let aranan = '';
const satirlar = new Map(); // kimlik -> satır

function goster(hal) {
  for (const b of hepsi('[data-hal]')) b.hidden = b.dataset.hal !== hal;
}
function el(ad, sinif, yazi) {
  const e = document.createElement(ad);
  if (sinif) e.className = sinif;
  if (yazi !== undefined) e.textContent = yazi;
  return e;
}
/** Aramada büyük-küçük harf ve Türkçe harf farkı gözetilmez; alt çizgi boşluk sayılır. */
const sade = (s) =>
  s
    .toLocaleLowerCase('tr')
    .replace(/[ıİ]/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const GRUP_ADI = Object.fromEntries(GRUPLAR.map((g) => [g.k, g.ad]));
const ARAMA = new Map(IZINLER.map((x) => [x.k, sade([x.ad, x.tr, x.ne, YOL_ADI[x.yol], GRUP_ADI[x.grup]].join(' '))]));
const ayni = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
const degisti = () => !kayitli || !ayni(secili, kayitli);
const uyar = (x) => (kaynak === 'hepsi' || (kaynak === 'liste' && x.liste) || (kaynak === 'microg' && x.microg)) && (!aranan || ARAMA.get(x.k).includes(aranan));

function sayiYaz() {
  const dikkat = SECILEBILEN.filter((x) => x.dikkat && secili.has(x.k)).length;
  bul('#sayi').textContent = `${secili.size} / ${SECILEBILEN.length} açık` + (dikkat ? ` · ${dikkat} tanesi geniş yetki` : '');
  bul('#kaydet').disabled = !degisti();
  for (const g of GRUPLAR) {
    const u = IZINLER.filter((x) => x.grup === g.k);
    bul(`#grup-${g.k} .izin-grup-sayi`).textContent = g.bilgi ? `${u.length} izin` : `${u.filter((x) => secili.has(x.k)).length} / ${u.filter(secilebilir).length} açık`;
  }
}

function satir(x) {
  const s = el('div', 'izin-satir' + (x.dikkat ? ' dikkat' : ''));
  s.dataset.k = x.k;
  const y = el('div', 'izin-yazi');
  const ust = el('div', 'izin-ust');
  ust.append(el('span', 'izin-tr', x.tr), el('span', 'izin-yol yol-' + x.yol, YOL_ADI[x.yol]));
  if (x.surum) ust.append(el('span', 'izin-surum', `Android ${x.surum}+`));
  if (x.dikkat) ust.append(el('span', 'izin-dikkat', 'Geniş yetki'));
  const ad = el('code', 'izin-ad');
  x.ad.split(/(?<=[._])/).forEach((p, n) => ad.append(...(n ? [document.createElement('wbr'), p] : [p]))); // uzun ad nokta ve alt çizgiden bölünür
  y.append(ust, ad, el('p', 'izin-ne', x.ne));
  s.append(y);
  if (secilebilir(x)) {
    const a = el('button', 'izin-anahtar');
    a.type = 'button';
    a.setAttribute('role', 'switch');
    a.setAttribute('aria-label', x.tr);
    a.dataset.k = x.k;
    a.setAttribute('aria-checked', String(secili.has(x.k)));
    a.addEventListener('click', () => {
      if (secili.has(x.k)) secili.delete(x.k);
      else secili.add(x.k);
      a.setAttribute('aria-checked', String(secili.has(x.k)));
      durumYaz('', '');
      sayiYaz();
    });
    s.append(a);
  }
  satirlar.set(x.k, s);
  return s;
}

function ciz() {
  const kok = bul('#gruplar');
  kok.textContent = '';
  satirlar.clear();
  for (const g of GRUPLAR) {
    const k = el('details', 'izin-grup' + (g.bilgi ? ' bilgi' : ''));
    k.id = 'grup-' + g.k;
    k.open = !g.bilgi;
    const b = el('summary', 'izin-grup-bas');
    b.append(el('span', 'izin-grup-ad', g.ad), el('span', 'izin-grup-sayi', ''));
    const l = el('div', 'izin-liste');
    for (const x of IZINLER.filter((y) => y.grup === g.k)) l.append(satir(x));
    k.append(b, el('p', 'izin-grup-ne', g.ne), l);
    kok.append(k);
  }
  bul('#say-hepsi').textContent = IZINLER.length;
  bul('#say-liste').textContent = IZINLER.filter((x) => x.liste).length;
  bul('#say-microg').textContent = IZINLER.filter((x) => x.microg).length;
  sayiYaz();
  suz();
}

/** Aramaya ve kaynağa uymayan satırları gizler. Süzgeç varken bulunanların grubu açık gelir. */
function suz() {
  const etkin = kaynak !== 'hepsi' || !!aranan;
  let toplam = 0;
  for (const g of GRUPLAR) {
    let n = 0;
    for (const x of IZINLER.filter((y) => y.grup === g.k)) {
      const u = uyar(x);
      satirlar.get(x.k).hidden = !u;
      if (u) n++;
    }
    const d = bul('#grup-' + g.k);
    d.hidden = n === 0;
    d.open = etkin ? n > 0 : !g.bilgi;
    toplam += n;
  }
  bul('#bos').hidden = toplam !== 0;
  bul('#sonuc').textContent = etkin ? `${toplam} izin gösteriliyor` : '';
}

function durumYaz(tur, yazi) {
  const d = bul('#durum');
  d.className = 'izin-durum' + (tur ? ' ' + tur : '');
  d.textContent = yazi;
}
function anahtarlariYaz() {
  for (const a of hepsi('.izin-anahtar')) a.setAttribute('aria-checked', String(secili.has(a.dataset.k)));
  durumYaz('', '');
  sayiYaz();
}

bul('#hepsi').addEventListener('click', () => {
  secili = new Set(VARSAYILAN);
  anahtarlariYaz();
});
bul('#hicbiri').addEventListener('click', () => {
  secili = new Set();
  anahtarlariYaz();
});
bul('#ara').addEventListener('input', (e) => {
  aranan = sade(e.target.value);
  suz();
});
for (const d of hepsi('[data-kaynak]'))
  d.addEventListener('click', () => {
    kaynak = d.dataset.kaynak;
    for (const o of hepsi('[data-kaynak]')) o.setAttribute('aria-pressed', String(o === d));
    suz();
  });
bul('#kaydet').addEventListener('click', async () => {
  bul('#kaydet').disabled = true;
  durumYaz('', 'Kaydediliyor…');
  try {
    const l = SECILEBILEN.filter((x) => secili.has(x.k)).map((x) => x.k);
    await izinSecimiYaz(l);
    kayitli = new Set(l);
    durumYaz('tamam', 'Kaydedildi.');
  } catch (e) {
    if (e.kod === 'oturum-yok') return goster('kapi');
    durumYaz('hata', hataSozu(e));
  }
  sayiYaz();
});

async function basla() {
  if (!ayarli() || !girisli()) {
    goster('kapi');
    return;
  }
  goster('yukleniyor');
  try {
    const p = await profilim();
    if (p.durum !== 'etkin' || p.rol !== 'yonetici') {
      goster('yetkisiz');
      return;
    }
    const k = await izinSecimi();
    const bilinen = new Set(SECILEBILEN.map((x) => x.k));
    kayitli = k && Array.isArray(k.secili) ? new Set(k.secili.filter((x) => bilinen.has(x))) : null;
    secili = new Set(kayitli || VARSAYILAN);
  } catch (e) {
    if (e.kod === 'oturum-yok') return goster('kapi');
    bul('#hata-yazi').textContent = hataSozu(e);
    goster('hata');
    return;
  }
  ciz();
  bul('.panel-menu a[aria-current]').scrollIntoView({ block: 'nearest', inline: 'end' }); // dar telefonda menünün sonundaki başlık görünsün
  if (!kayitli) durumYaz('', 'Henüz kaydedilmedi. Hepsi açık geldi; bakıp “Kaydet”e bas.');
  goster('liste');
}
bul('#yeniden').addEventListener('click', basla);
basla();
