// Yönetici paneli · Kalıcı Uygulamalar: Asistan kurulan her arabada Uygulama Depo'da hazır çıkan uygulamalar.
// Ekleme, yenisiyle güncelleme, adını düzenleme, listeden çıkarma. Her değişiklik telefondaki kod uygulamasının koduyla yapılır.
import { ayarli, girisli, profilim, kodKimligi, kodDogrula, kaliciUygulamalar, kaliciYol, kaliciParcaYukle, kaliciYayinla, kaliciDuzenle, kaliciKaldir, kaliciCop, kaliciParcaSil, KALICI_PARCA } from './arka.js?v=14';
import { apkBilgi } from './apk.js?v=14';
import { ozet256 } from './kurucu.js';

const EN_BUYUK = 314572800; // tek dosya: 300 MB (150 parça)
const YER = 900000000; // bütün kalıcı uygulamalar: 900 MB (sunucudaki sınırla aynı)
const EN_COK = 40;
const bul = (s) => document.querySelector(s);
const hepsi = (s) => [...document.querySelectorAll(s)];
const ADLAR = { 'app.revanced.android.gms': 'microG Services', 'com.google.android.gms': 'Google Play Hizmetleri', 'com.bizimyol.telefon': 'Bizim Yol', 'com.kadran.app': 'Kadran' };

const HATA_SOZU = {
  ag: 'Sunucuya ulaşılamadı. İnternetini kontrol et, sonra yeniden dene.',
  'cok-istek': 'Çok fazla deneme yapıldı. Birkaç dakika sonra yeniden dene.',
  'yetki-yok': 'Bunun için yetkin yok.',
  'kod-yanlis': 'Kod yanlış ya da süresi geçmiş. Uygulamadaki yeni kodu yaz.',
  'kod-gerek': 'Kodun süresi geçti. Uygulamadaki yeni kodu yazıp yeniden dene.',
  'kod-kapali': 'Kodlu koruma Supabase’te kapalı.',
  gecersiz: 'Bilgiler kabul edilmedi. Adı ve açıklamayı kontrol et.',
  'eski-surum': 'Listedeki sürüm bu dosyadan daha yeni.',
  'imza-baska': 'Bu dosyayı başka biri imzalamış. Arabalar bunu güncelleme olarak kurmaz; yüklenemez.',
  'dosya-yok': 'Dosya sunucuya tam ulaşmamış. Yeniden dene.',
  'liste-dolu': `Liste dolu: en çok ${EN_COK} uygulama olabilir.`,
  'yer-yok': 'Yer kalmadı. Önce listeden bir uygulama çıkar.',
  'uygulama-yok': 'Bu uygulama listede yok. Sayfayı yenile.',
  // dosya denetimi
  bozuk: 'Bu dosya okunamadı. Tek parça bir APK olmalı; XAPK ya da APKS paketleri olmaz.',
  'imza-yok': 'Bu dosya imzalanmamış; Android imzasız uygulamayı kurmaz. Yüklenemez.',
  'cok-buyuk': 'Dosya 300 MB’tan büyük, yüklenemez.',
};
const hataSozu = (e) => (e && e.soz) || HATA_SOZU[e && e.kod] || 'Bir şey ters gitti. Biraz sonra yeniden dene.';

let liste = [];
let etmen = null; // kod uygulamasının kimliği
let sonKod = 0; // kodun en son doğrulandığı an
let secilen = null; // { dosya, bilgi, boy, sha256, parca, yol, eski, yuklenen }
let hedef = null; // "Güncelle"ye basılan uygulamanın paketi: seçilen dosya o uygulama olmalı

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
const mb = (n) => (n < 1e7 ? (n / 1e6).toFixed(1).replace('.', ',') : (n / 1e6).toFixed(0)) + '\u00a0MB';
const gun = (iso) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
const surumYazi = (ad, kod) => (ad ? ad : String(kod));
/** Yazılan kod: boşluklar atılır; 6 rakam değilse boş döner. */
const kodOku = (s) => {
  const k = bul(s).value.replace(/\s/g, '');
  return /^\d{6}$/.test(k) ? k : '';
};
const kodTaze = () => Date.now() - sonKod < 10 * 60_000; // sunucu 15 dakikaya kadar kabul eder
const parcalar = (u) => Array.from({ length: u.parca }, (_, i) => `${u.yol}/${i}`);
/** Paket adından görünen ad önerisi: bilinen uygulamalar, yoksa adın son parçası. */
function adOner(paket) {
  if (ADLAR[paket]) return ADLAR[paket];
  const son = paket.split('.').filter((p) => !['android', 'app', 'apps', 'mobile', 'client'].includes(p)).pop() || paket;
  return son.charAt(0).toLocaleUpperCase('tr') + son.slice(1);
}

function kapiyaMi(e) {
  if (e.kod !== 'oturum-yok') return false;
  if (bul('#onay').open) bul('#onay').close();
  goster('kapi');
  return true;
}

// ------------------------------------------------------------------ liste

function dugme(yazi, ad, is, sinif = 'dugme ikinci kucuk') {
  const d = el('button', sinif, yazi);
  d.type = 'button';
  d.setAttribute('aria-label', `${yazi}: ${ad}`);
  d.addEventListener('click', is);
  return d;
}

function ciz() {
  bul('#koruma-yok').hidden = etmen !== null;
  bul('#yukle').hidden = etmen === null;
  const l = bul('#liste');
  l.textContent = '';
  for (const u of liste) {
    const li = el('li', 'kullanici kalici-satir'), kim = el('div', 'kim'), ust = el('span', 'ad');
    li.dataset.paket = u.paket;
    ust.append(el('span', '', u.ad), el('span', 'surum-rozet', surumYazi(u.surum_adi, u.surum_kodu)));
    kim.append(ust, el('span', 'eposta kalici-paket', u.paket));
    if (u.aciklama) kim.append(el('span', 'surum-not', u.aciklama));
    kim.append(el('span', 'bilgi', `${mb(u.boy)} · ${gun(u.degisti)}`));
    li.append(kim);
    if (etmen) {
      const i = el('div', 'islem');
      i.append(dugme('Güncelle', u.ad, () => guncelleSec(u)), dugme('Düzenle', u.ad, () => duzenleSor(u)), dugme('Çıkar', u.ad, () => kaldirSor(u), 'dugme ikinci kucuk sil'));
      li.append(i);
    }
    l.append(li);
  }
  bul('#bos').hidden = liste.length > 0;
  const dolu = liste.reduce((t, u) => t + u.boy, 0), y = Math.min(100, Math.round((100 * dolu) / YER));
  bul('#yer-dolgu').style.width = y + '%';
  bul('#yer-cubuk').setAttribute('aria-valuenow', String(y));
  bul('#yer-yazi').textContent = `Kullanılan yer: ${mb(dolu)} / ${mb(YER)} · ${liste.length} uygulama`;
}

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
  bul('#onay-tamam').classList.toggle('tehlike', !!i.tehlike);
  bul('#onay-duzen').hidden = !i.duzen;
  bul('#onay-ilerleme').hidden = true;
  hata('#onay-hata', '');
  kodAlani();
  bul('#onay').showModal();
  (i.duzen ? bul('#onay-ad') : kodTaze() ? bul('#onay-vazgec') : bul('#onay-kod')).focus();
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
  if (is.duzen && !bul('#onay-ad').value.trim()) {
    hata('#onay-hata', 'Görünen adı yaz.');
    return;
  }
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
    const bitti = await is.yap();
    liste = await kaliciUygulamalar().catch(() => liste);
    bul('#onay').close();
    bul('#liste-durum').textContent = bitti;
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

/** Depoda sahipsiz kalan eski parçaları siler (olmazsa sonraki sefere kalır). */
async function temizle(ek = []) {
  try {
    await kaliciParcaSil([...new Set([...ek, ...(await kaliciCop())])]);
  } catch {
    /* temizlik kritik değil */
  }
}

// ------------------------------------------------------------------ dosya seçme ve yükleme

function dosyayiBirak() {
  secilen = null;
  hedef = null;
  bul('#dosya').value = '';
  bul('#dosya-bilgi').hidden = true;
  bul('#dosya-sec').textContent = 'Dosya seç';
  bul('#yukle-baslik').textContent = 'Uygulama ekle';
}

function guncelleSec(u) {
  dosyayiBirak();
  hata('#dosya-hata', '');
  hedef = u.paket;
  bul('#yukle-baslik').textContent = `${u.ad}: yeni sürümü seç`;
  bul('#yukle').scrollIntoView({ block: 'start', behavior: 'smooth' });
  bul('#dosya').click();
}

function kunye(satirlar) {
  const dl = bul('#dosya-kunye');
  dl.textContent = '';
  for (const [ad, deger] of satirlar) dl.append(el('dt', '', ad), el('dd', '', deger));
}

bul('#dosya').addEventListener('change', async () => {
  const dosya = bul('#dosya').files[0];
  if (!dosya) return;
  const istenen = hedef;
  dosyayiBirak();
  hedef = istenen;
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
    let bilgi;
    try {
      bilgi = await apkBilgi(veri);
    } catch (e) {
      throw e.kod === 'imza-baska' ? { soz: 'Bu dosyanın imzaları birbirini tutmuyor; bozulmuş olabilir. Yüklenemez.' } : { kod: e.kod === 'imza-yok' ? 'imza-yok' : 'bozuk' };
    }
    if (bilgi.parcali) throw { soz: 'Bu dosya parçalı bir uygulamanın yalnız bir parçası; arabaya tek başına kurulmaz. Uygulamanın tek parça APK dosyası gerekir.' };
    const eski = liste.find((u) => u.paket === bilgi.paket) || null;
    if (istenen && bilgi.paket !== istenen) throw { soz: `Bu dosya ${liste.find((u) => u.paket === istenen)?.ad || istenen} değil, başka bir uygulama (${bilgi.paket}).` };
    const sha256 = await ozet256(veri);
    const boy = veri.length;
    veri = null;
    if (eski) {
      if (bilgi.surumKodu < eski.surum_kodu) throw { soz: `Listedeki sürüm daha yeni (${surumYazi(eski.surum_adi, eski.surum_kodu)}). Bu dosya ${surumYazi(bilgi.surum, bilgi.surumKodu)}.` };
      if (eski.sha256 === sha256) throw { soz: 'Bu dosya zaten yüklü.' };
      if (eski.imza && bilgi.imza !== eski.imza) throw { kod: 'imza-baska' };
    } else if (liste.length >= EN_COK) {
      throw { kod: 'liste-dolu' };
    }
    const bosYer = YER - liste.filter((u) => u.paket !== bilgi.paket).reduce((t, u) => t + u.boy, 0);
    if (boy > bosYer) throw { soz: `Yer yetmiyor: bu dosya ${mb(boy)}, boş yer ${mb(Math.max(0, bosYer))}.` };
    secilen = { dosya, bilgi, boy, sha256, parca: Math.ceil(boy / KALICI_PARCA), yol: kaliciYol(bilgi.paket, bilgi.surumKodu, sha256), eski, yuklenen: 0 };
    bul('#dosya-ozet').textContent = eski ? `Güncelleme: ${surumYazi(eski.surum_adi, eski.surum_kodu)} → ${surumYazi(bilgi.surum, bilgi.surumKodu)}` : 'Yeni uygulama';
    kunye([
      ['Paket', bilgi.paket],
      ['Sürüm', bilgi.surum ? `${bilgi.surum} (${bilgi.surumKodu})` : String(bilgi.surumKodu)],
      ['Boy', mb(boy)],
      ['İmza', bilgi.imza ? bilgi.imza.slice(0, 16) + '…' + (eski && eski.imza ? ' (öncekiyle aynı)' : '') : 'okunamadı (eski tür imza)'],
      ['İstediği izin', `${bilgi.izinler.length} tane`],
    ]);
    bul('#ad').value = eski ? eski.ad : adOner(bilgi.paket);
    bul('#aciklama').value = eski ? eski.aciklama : '';
    bul('#yayinla').textContent = eski ? 'Güncelle' : 'Ekle';
    bul('#yukle-baslik').textContent = eski ? `${eski.ad}: güncelle` : 'Uygulama ekle';
    bul('#dosya-bilgi').hidden = false;
  } catch (e) {
    hata('#dosya-hata', hataSozu(e));
    hedef = null;
    bul('#yukle-baslik').textContent = 'Uygulama ekle';
  }
  bul('#dosya-sec').textContent = secilen ? 'Başka dosya seç' : 'Dosya seç';
});
bul('#dosya-vazgec').addEventListener('click', () => {
  dosyayiBirak();
  hata('#dosya-hata', '');
});

/** Dosyayı parça parça yükler; yarıda kalırsa kaldığı parçadan sürer. */
async function yukle(s) {
  for (let i = s.yuklenen; i < s.parca; i++) {
    const parca = s.dosya.slice(i * KALICI_PARCA, Math.min(s.boy, (i + 1) * KALICI_PARCA), 'application/octet-stream');
    try {
      await kaliciParcaYukle(s.yol, i, parca);
    } catch (e) {
      if (e.kod !== 'ag') throw e;
      await new Promise((r) => setTimeout(r, 1500)); // bağlantı bir an gittiyse bir kez daha denenir
      await kaliciParcaYukle(s.yol, i, parca);
    }
    s.yuklenen = i + 1;
    ilerle(s.yuklenen / s.parca, `Yükleniyor: ${mb(Math.min(s.boy, s.yuklenen * KALICI_PARCA))} / ${mb(s.boy)}`);
  }
}

bul('#yayinla').addEventListener('click', () => {
  const s = secilen;
  if (!s) return;
  const ad = bul('#ad').value.trim(), aciklama = bul('#aciklama').value.trim();
  if (!ad) {
    hata('#dosya-hata', 'Görünen adı yaz.');
    bul('#ad').focus();
    return;
  }
  hata('#dosya-hata', '');
  const surum = surumYazi(s.bilgi.surum, s.bilgi.surumKodu);
  sor({
    baslik: s.eski ? `${ad} güncellensin mi?` : `${ad} eklensin mi?`,
    yazi: s.eski ? `Arabalarda ${surum} sürümü görünür. Eski dosya depodan silinir.` : 'Asistan kurulan her arabada Uygulama Depo’da hazır çıkar. Arabada silinemez.',
    tamam: s.eski ? 'Güncelle' : 'Ekle',
    suren: 'Yükleniyor…',
    yap: async () => {
      ilerle(s.yuklenen / s.parca, 'Yükleniyor. Sayfayı kapatma.');
      await yukle(s);
      try {
        await kaliciYayinla({ paket: s.bilgi.paket, ad, aciklama, surumKodu: s.bilgi.surumKodu, surum: s.bilgi.surum, boy: s.boy, sha256: s.sha256, imza: s.bilgi.imza, parca: s.parca });
      } catch (e) {
        if (e.kod === 'dosya-yok') s.yuklenen = 0; // parçalar eksik çıktı: sonraki denemede baştan bakılır (yüklü olanlar atlanır)
        throw e;
      }
      await temizle(s.eski && s.eski.yol !== s.yol ? parcalar(s.eski) : []);
      const eski = s.eski;
      dosyayiBirak();
      return eski ? `${ad} güncellendi: ${surum}.` : `${ad} eklendi.`;
    },
  });
});

function duzenleSor(u) {
  bul('#onay-ad').value = u.ad;
  bul('#onay-aciklama').value = u.aciklama;
  sor({
    baslik: `${u.ad}: adını düzenle`,
    yazi: 'Arabada görünen adı ve açıklamayı değiştirir. Dosya aynı kalır.',
    tamam: 'Kaydet',
    suren: 'Kaydediliyor…',
    duzen: true,
    yap: async () => {
      const ad = bul('#onay-ad').value.trim();
      await kaliciDuzenle(u.paket, ad, bul('#onay-aciklama').value.trim());
      return `${ad} kaydedildi.`;
    },
  });
}

function kaldirSor(u) {
  sor({
    baslik: `${u.ad} listeden çıkarılsın mı?`,
    yazi: 'Yeni kurulumlarda artık çıkmaz; dosyası depodan silinir. Arabalara daha önce kurulmuş olan uygulama yerinde kalır.',
    tamam: 'Listeden çıkar',
    suren: 'Çıkarılıyor…',
    tehlike: true,
    yap: async () => {
      await kaliciKaldir(u.paket);
      await temizle(parcalar(u));
      if (secilen && secilen.bilgi.paket === u.paket) dosyayiBirak();
      return `${u.ad} listeden çıkarıldı.`;
    },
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
    [liste, etmen] = await Promise.all([kaliciUygulamalar(), kodKimligi()]);
  } catch (e) {
    if (!kapiyaMi(e)) {
      bul('#hata-yazi').textContent = hataSozu(e);
      goster('hata');
    }
    return;
  }
  ciz();
  goster('liste');
  bul('.panel-menu a[aria-current]').scrollIntoView({ block: 'nearest', inline: 'end' }); // dar telefonda menünün sonundaki başlık görünsün
}
bul('#yeniden').addEventListener('click', basla);
basla();
