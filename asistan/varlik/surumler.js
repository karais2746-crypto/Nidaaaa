// Yönetici paneli · Sürümler: kodlu koruma, yeni sürüm yayınlama, geri çekme.
import { ayarli, girisli, profilim, kodKimligi, kodKur, kodDogrula, surumler, surumYukle, surumYayinla, surumDurumu } from './arka.js?v=10';
import { apkOku } from './apk.js?v=10';
import { ozet256 } from './kurucu.js';

const EN_BUYUK = 52428800; // deponun sınırı
const bul = (s) => document.querySelector(s);
const hepsi = (s) => [...document.querySelectorAll(s)];

const HATA_SOZU = {
  ag: 'Sunucuya ulaşılamadı. İnternetini kontrol et, sonra yeniden dene.',
  'cok-istek': 'Çok fazla deneme yapıldı. Birkaç dakika sonra yeniden dene.',
  'yetki-yok': 'Bunun için yetkin yok.',
  'kod-yanlis': 'Kod yanlış ya da süresi geçmiş. Uygulamadaki yeni kodu yaz.',
  'kod-gerek': 'Kodun süresi geçti. Uygulamadaki yeni kodu yazıp yeniden dene.',
  'kod-kapali': 'Kodlu koruma Supabase’te kapalı.',
  'eski-surum': 'Bu numaradan büyük ya da aynı numaralı bir sürüm zaten var.',
  'dosya-yok': 'Dosya sunucuya tam ulaşmamış. Yeniden dene.',
  'surum-yok': 'Bu sürüm bulunamadı. Sayfayı yenile.',
  // dosya denetimi
  bozuk: 'Bu dosya okunamadı. Dosya yarım inmiş ya da APK değil.',
  'paket-baska': 'Bu dosya Asistan değil, başka bir uygulama.',
  'imza-baska': 'Bu dosya Asistan’ın imzasını taşımıyor. Yayınlanamaz.',
  'imza-yok': 'Bu dosyada geçerli imza yok. Yayınlanamaz.',
  'cok-buyuk': 'Dosya 50 MB’tan büyük, yüklenemez.',
};
const hataSozu = (e) => HATA_SOZU[e && e.kod] || 'Bir şey ters gitti. Biraz sonra yeniden dene.';

let liste = [];
let site = null; // sitenin içindeki sürüm
let etmen = null; // kod uygulamasının kimliği
let sonKod = 0; // kodun en son doğrulandığı an
let secilen = null; // { dosya, bilgi, sha256 }

function goster(hal) {
  for (const b of hepsi('[data-hal]')) b.hidden = b.dataset.hal !== hal;
}
function hata(secici, yazi) {
  const e = bul(secici);
  e.hidden = !yazi;
  e.textContent = yazi || '';
}
function el(ad, sinif, yazi) {
  const e = document.createElement(ad);
  if (sinif) e.className = sinif;
  if (yazi !== undefined) e.textContent = yazi;
  return e;
}
const mb = (n) => (n / 1e6).toFixed(0) + '\u00a0MB';
const gun = (iso) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
/** Yazılan kod: boşluklar atılır; 6 rakam değilse boş döner. */
const kodOku = (s) => {
  const k = bul(s).value.replace(/\s/g, '');
  return /^\d{6}$/.test(k) ? k : '';
};
const kodTaze = () => Date.now() - sonKod < 10 * 60_000; // sunucu 15 dakikaya kadar kabul eder

function kapiyaMi(e) {
  if (e.kod !== 'oturum-yok') return false;
  if (bul('#onay').open) bul('#onay').close();
  goster('kapi');
  return true;
}

// ------------------------------------------------------------------ liste

function kurulan() {
  const y = liste.find((s) => s.durum === 'yayinda');
  return y && !(site && site.surumKodu >= y.kod) ? y.kod : null;
}

function satir({ ad, rozet, sinif, bilgi, not, dugme }) {
  const li = el('li', 'kullanici'), kim = el('div', 'kim'), ust = el('span', 'ad');
  ust.append(el('span', '', ad));
  if (rozet) ust.append(el('span', sinif, rozet));
  kim.append(ust, el('span', 'bilgi', bilgi));
  if (not) kim.append(el('span', 'surum-not', not));
  li.append(kim);
  if (dugme) {
    const i = el('div', 'islem');
    i.append(dugme);
    li.append(i);
  }
  return li;
}

function ciz() {
  bul('#koruma').hidden = etmen !== null;
  bul('#yukle').hidden = etmen === null;
  const simdi = kurulan();
  const satirlar = liste.map((s) => {
    let d = null;
    if (etmen) {
      const geri = s.durum === 'yayinda';
      d = el('button', 'dugme ikinci kucuk', geri ? 'Geri çek' : 'Yeniden yayınla');
      d.type = 'button';
      d.setAttribute('aria-label', d.textContent + ': ' + s.ad);
      d.addEventListener('click', () => durumSor(s, geri));
    }
    return satir({
      ad: s.ad, bilgi: `${gun(s.olusturma)} · ${mb(s.boy)}`, not: s.notlar, dugme: d,
      rozet: s.kod === simdi ? 'Şu an kuruluyor' : s.durum === 'geri' ? 'Geri çekildi' : '', sinif: s.durum === 'geri' ? 'durdu-rozet' : 'yayin-rozet',
    });
  });
  if (site) satirlar.push(satir({ ad: site.surum, bilgi: `Sitenin içindeki sürüm · ${mb(site.boy)}`, rozet: simdi === null ? 'Şu an kuruluyor' : '', sinif: 'yayin-rozet' }));
  bul('#liste').replaceChildren(...satirlar);
}

// ------------------------------------------------------------------ kodlu korumanın kurulması

let kurulum = null;
bul('#koruma-basla').addEventListener('click', async () => {
  const d = bul('#koruma-basla');
  d.disabled = true;
  hata('#koruma-hata', '');
  try {
    kurulum = await kodKur();
    const kare = kurulum.kare.startsWith('data:') ? kurulum.kare.slice(kurulum.kare.indexOf(',') + 1) : kurulum.kare;
    bul('#koruma-kare').src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(kare);
    bul('#koruma-anahtar').textContent = kurulum.anahtar;
    bul('#koruma-ac').hidden = !kurulum.adres.startsWith('otpauth://');
    if (kurulum.adres.startsWith('otpauth://')) bul('#koruma-ac').href = kurulum.adres;
    bul('#koruma-basla-alani').hidden = true;
    bul('#koruma-adim').hidden = false;
  } catch (e) {
    if (!kapiyaMi(e)) hata('#koruma-hata', hataSozu(e));
  }
  d.disabled = false;
});
bul('#koruma-form').addEventListener('submit', async (o) => {
  o.preventDefault();
  const kod = kodOku('#koruma-kod'), d = bul('#koruma-bitir');
  if (d.disabled) return;
  if (!kod) {
    hata('#koruma-hata', '6 haneli kodu yaz.');
    return;
  }
  d.disabled = true;
  hata('#koruma-hata', '');
  try {
    await kodDogrula(kurulum.id, kod);
    etmen = kurulum.id;
    sonKod = Date.now();
    kurulum = null;
    bul('#koruma-adim').remove(); // anahtar sayfada kalmasın
    bul('#liste-durum').textContent = 'Koruma kuruldu. Artık yayınlamak için kod gerekiyor.';
    ciz();
  } catch (e) {
    bul('#koruma-kod').value = '';
    if (!kapiyaMi(e)) hata('#koruma-hata', hataSozu(e));
  }
  d.disabled = false;
});

// ------------------------------------------------------------------ onay penceresi: kod ister, işi yapar

let is = null;
let suruyor = false;
function kodAlani() {
  bul('#onay-kod-alani').hidden = kodTaze();
  bul('#onay-kod').value = '';
}
function sor(i) {
  is = i;
  bul('#onay-baslik').textContent = i.baslik;
  bul('#onay-yazi').textContent = i.yazi;
  bul('#onay-tamam').textContent = i.tamam;
  bul('#onay-ilerleme').hidden = true;
  hata('#onay-hata', '');
  kodAlani();
  bul('#onay').showModal();
  (kodTaze() ? bul('#onay-vazgec') : bul('#onay-kod')).focus();
}
function ilerle(oran, yazi) {
  bul('#onay-ilerleme').hidden = false;
  const y = Math.round(oran * 100), c = bul('#onay-ilerleme .cubuk');
  c.setAttribute('aria-valuenow', String(y));
  c.firstElementChild.style.width = y + '%';
  bul('#onay-ilerleme-yazi').textContent = yazi;
}
bul('#onay-vazgec').addEventListener('click', () => bul('#onay').close());
bul('#onay').addEventListener('cancel', (o) => suruyor && o.preventDefault());
window.addEventListener('beforeunload', (o) => suruyor && o.preventDefault());
bul('#onay-form').addEventListener('submit', async (o) => {
  o.preventDefault();
  if (suruyor) return;
  const t = bul('#onay-tamam'), v = bul('#onay-vazgec');
  const kod = kodTaze() ? null : kodOku('#onay-kod');
  if (kod === '') {
    hata('#onay-hata', '6 haneli kodu yaz.');
    return;
  }
  suruyor = t.disabled = v.disabled = true;
  t.textContent = is.suren;
  hata('#onay-hata', '');
  try {
    if (kod) {
      await kodDogrula(etmen, kod);
      sonKod = Date.now();
      kodAlani();
    }
    await is.yap();
    liste = await surumler().catch(() => liste);
    bul('#onay').close();
    bul('#liste-durum').textContent = is.bitti;
    hata('#liste-hata', '');
    ciz();
  } catch (e) {
    if (e.kod === 'kod-gerek') sonKod = 0;
    bul('#onay-ilerleme').hidden = true;
    kodAlani();
    if (!kapiyaMi(e)) hata('#onay-hata', hataSozu(e));
  }
  suruyor = t.disabled = v.disabled = false;
  t.textContent = is.tamam;
});

// ------------------------------------------------------------------ yayınlama

function dosyayiBirak() {
  secilen = null;
  bul('#dosya').value = '';
  bul('#dosya-bilgi').hidden = true;
  bul('#notlar').value = '';
}
bul('#dosya').addEventListener('change', async () => {
  const dosya = bul('#dosya').files[0];
  if (!dosya) return;
  const not = bul('#notlar').value;
  dosyayiBirak();
  bul('#notlar').value = not;
  hata('#dosya-hata', '');
  bul('#liste-durum').textContent = '';
  bul('#dosya-sec').textContent = 'Denetleniyor…';
  try {
    if (dosya.size > EN_BUYUK) throw { kod: 'cok-buyuk' };
    let veri;
    try {
      veri = new Uint8Array(await dosya.arrayBuffer());
    } catch {
      throw { kod: 'bozuk' };
    }
    const bilgi = await apkOku(veri);
    const enYeni = Math.max(site?.surumKodu || 0, ...liste.map((s) => s.kod));
    if (bilgi.surumKodu <= enYeni) {
      hata('#dosya-hata', `Bu dosya ${bilgi.surum} sürümü. Yayınlamak için daha yeni bir sürüm gerekiyor.`);
    } else {
      secilen = { bilgi, boy: veri.length, sha256: await ozet256(veri), veri: new Blob([veri]) };
      bul('#dosya-ozet').textContent = `Asistan ${bilgi.surum} · ${mb(veri.length)} · imzası doğru`;
      bul('#dosya-bilgi').hidden = false;
    }
  } catch (e) {
    hata('#dosya-hata', hataSozu(e));
  }
  bul('#dosya-sec').textContent = secilen ? 'Başka dosya seç' : 'Dosya seç';
});

bul('#yayinla').addEventListener('click', () => {
  const s = secilen;
  if (!s) return;
  sor({
    baslik: `${s.bilgi.surum} yayınlansın mı?`,
    yazi: 'Bundan sonra kabloyla kuran herkese bu sürüm kurulur. Sorun çıkarsa geri çekebilirsin.',
    tamam: 'Yayınla',
    suren: 'Yayınlanıyor…',
    bitti: `${s.bilgi.surum} yayında.`,
    yap: async () => {
      if (!s.yuklendi) {
        ilerle(0, 'Yükleniyor. Sayfayı kapatma.');
        await surumYukle(s.bilgi.surumKodu, s.sha256, s.veri, (o) => ilerle(o, `Yükleniyor: ${mb(s.boy * o)} / ${mb(s.boy)}`));
        s.yuklendi = true;
      }
      await surumYayinla({ kod: s.bilgi.surumKodu, ad: s.bilgi.surum, boy: s.boy, sha256: s.sha256, notlar: bul('#notlar').value.trim() });
      dosyayiBirak();
      bul('#dosya-sec').textContent = 'Dosya seç';
    },
  });
});

function durumSor(s, geri) {
  const kalan = liste.find((x) => x.durum === 'yayinda' && x.kod !== s.kod)?.ad || site?.surum;
  sor({
    baslik: geri ? `${s.ad} geri çekilsin mi?` : `${s.ad} yeniden yayınlansın mı?`,
    yazi: geri ? `Yeni kurulumlarda ${kalan ? kalan + ' kurulur' : 'sürüm kalmaz'}. Arabalara daha önce kurulmuş olanlar değişmez.` : 'Daha yeni bir sürüm yayında değilse kurulumlarda bu sürüm kullanılır.',
    tamam: geri ? 'Geri çek' : 'Yeniden yayınla',
    suren: 'Bekle…',
    bitti: geri ? `${s.ad} geri çekildi.` : `${s.ad} yeniden yayında.`,
    yap: () => surumDurumu(s.kod, geri ? 'geri' : 'yayinda'),
  });
}

// ------------------------------------------------------------------ açılış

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
    [liste, etmen, site] = await Promise.all([
      surumler(),
      kodKimligi(),
      fetch('../../surum.json', { cache: 'no-store' }).then((y) => (y.ok ? y.json() : null)).catch(() => null),
    ]);
  } catch (e) {
    if (!kapiyaMi(e)) {
      bul('#hata-yazi').textContent = hataSozu(e);
      goster('hata');
    }
    return;
  }
  ciz();
  goster('liste');
}
bul('#yeniden').addEventListener('click', basla);
basla();
