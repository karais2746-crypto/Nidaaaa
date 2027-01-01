// Kurulum portalının davranışı: adımlar arası geçiş, arabaya bağlanma, kurulumun ekrana yansıması.
import { Adb, Anahtar, UsbTasima, AdbHata } from './adb.js';
import { apkOku, ApkHata } from './apk.js?v=10';
import { yayindakiSurum, surumDosyasi } from './arka.js?v=10';
import { kur, ozet256, KurulumHata, bilgiDenetle } from './kurucu.js';

const bul = (s) => document.querySelector(s);
const hepsi = (s) => [...document.querySelectorAll(s)];

const SIRA = { tur: 0, bul: 0, hazirlik: 1, baglan: 2, kur: 3, bitti: 5 };
const GERI_DONULUR = new Set(['tur', 'bul', 'hazirlik', 'baglan']);
const ANAHTAR_YERI = 'asistan.kurulum.anahtar';
const DESTEK = '../destek/';

const d = {
  ekran: 'tur',
  tur: 'adb',
  isaret: [false, false, false],
  bilgi: null,
  bilgiSozu: null,
  apk: null,
  adb: null,
  tasima: null,
  bekliyor: false, // bağlanma sürüyor
  kuruyor: false, // kurulum sürüyor
  denemeNo: 0,
  surunme: 0,
};

// ------------------------------------------------------------------ ekranlar

function goster(ekran) {
  d.ekran = ekran;
  for (const b of hepsi('[data-ekran]')) b.hidden = b.dataset.ekran !== ekran;
  const sira = SIRA[ekran] ?? 0;
  hepsi('#cubuk li').forEach((li, i) => {
    if (i < sira) li.dataset.durum = 'bitti';
    else if (i === sira) li.dataset.durum = 'simdi';
    else delete li.dataset.durum;
    if (i === sira) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  const baslik = bul(`[data-ekran="${ekran}"] h1`);
  if (baslik) baslik.focus({ preventScroll: true });
}

/** İleri gidiş: tarayıcının geri tuşu bir önceki adıma dönsün diye geçmişe yazılır. */
function git(ekran) {
  if (d.ekran === ekran) return;
  history.pushState({ ekran }, '');
  goster(ekran);
}

function cip(durum, yazi) {
  bul('#cip').dataset.durum = durum;
  bul('#cip-yazi').textContent = yazi;
}

const satirlar = [];
function gunluk(satir) {
  satirlar.push(satir);
  if (satirlar.length > 400) satirlar.shift();
  bul('#gunluk').textContent = satirlar.join('\n');
  bul('#ayrinti').hidden = false;
}

/** Bayt sayısını MB olarak yazar (dosya yöneticilerinin gösterdiği gibi, 1 MB = 1.000.000 bayt). */
const mb = (n) => (n / 1e6).toFixed(n < 1e7 ? 1 : 0);

// ------------------------------------------------------------------ sürüm bilgisi ve dosya

/** Sitenin kendi içindeki sürüm. */
async function sitedekiSurum() {
  const y = await fetch('../surum.json', { cache: 'no-store' });
  if (!y.ok) throw new Error('sürüm bilgisi alınamadı (' + y.status + ')');
  const b = bilgiDenetle(await y.json());
  if (typeof b.dosya !== 'string' || !/^[A-Za-z0-9_.-]+$/.test(b.dosya)) throw new KurulumHata('bilgi-bozuk', 'sürüm bilgisi okunamadı');
  return { surum: b.surum, surumKodu: b.surumKodu, boy: b.boy, sha256: b.sha256, adres: '../' + b.dosya, notlar: '' };
}

/** Yönetici panelinden yayınlanan sürüm. Hizmete ulaşılamazsa null: sitedeki sürümle devam edilir. */
async function paneldekiSurum() {
  try {
    const y = await Promise.race([yayindakiSurum(), new Promise((_, olmadi) => setTimeout(() => olmadi(new Error('geç kaldı')), 6000))]);
    const iyi = y && Number.isInteger(y.kod) && y.kod > 0 && Number.isInteger(y.boy) && y.boy > 0 && y.boy <= 52428800 && /^[0-9a-f]{64}$/.test(y.sha256) && /^[0-9A-Za-z.+-]{1,30}$/.test(y.ad);
    return iyi ? { surum: y.ad, surumKodu: y.kod, boy: y.boy, sha256: y.sha256, adres: surumDosyasi(y.kod, y.sha256), notlar: String(y.notlar || '') } : null;
  } catch {
    return null;
  }
}

/** Kurulacak sürüm: ikisinden yenisi. Komutlarda geçen paket ve izinler buradan değil, indirilen dosyanın kendisinden okunur. */
function bilgiAl() {
  d.bilgiSozu ||= Promise.allSettled([sitedekiSurum(), paneldekiSurum()])
    .then(([site, panel]) => {
      const p = panel.value;
      if (site.status === 'rejected' && !p) throw site.reason;
      d.bilgi = p && !(site.value && site.value.surumKodu >= p.surumKodu) ? p : site.value;
      return d.bilgi;
    })
    .catch((e) => {
      d.bilgiSozu = null;
      throw e;
    });
  return d.bilgiSozu;
}

class IndirmeHata extends Error {
  constructor(kod, ileti) {
    super(ileti);
    this.kod = kod;
  }
}

async function apkAl(ilerleme) {
  if (d.apk) return d.apk;
  const b = await bilgiAl();
  let y;
  try {
    y = await fetch(b.adres, { credentials: 'omit' });
  } catch (e) {
    throw new IndirmeHata('indirilemedi', String(e && e.message));
  }
  if (!y.ok || !y.body) throw new IndirmeHata('indirilemedi', 'sunucu ' + y.status + ' dedi');
  const veri = new Uint8Array(b.boy);
  const okuyucu = y.body.getReader();
  let n = 0;
  for (;;) {
    let parca;
    try {
      parca = await okuyucu.read();
    } catch (e) {
      throw new IndirmeHata('indirilemedi', String(e && e.message));
    }
    if (parca.done) break;
    if (n + parca.value.length > veri.length) throw new IndirmeHata('bozuk', 'dosya beklenenden uzun');
    veri.set(parca.value, n);
    n += parca.value.length;
    ilerleme(n, b.boy);
  }
  if (n !== b.boy) throw new IndirmeHata('bozuk', 'dosya yarım indi');
  if ((await ozet256(veri)) !== b.sha256) throw new IndirmeHata('bozuk', 'dosyanın özeti tutmuyor');
  const ic = await apkOku(veri); // Asistan'ın kendisi değilse burada durur
  if (ic.surumKodu !== b.surumKodu) throw new IndirmeHata('bozuk', 'dosyanın sürümü beklenenden farklı');
  d.bilgi = { ...b, ...ic };
  d.apk = veri;
  return veri;
}

async function anahtarAl() {
  try {
    const kayitli = JSON.parse(localStorage.getItem(ANAHTAR_YERI) || 'null');
    if (Anahtar.gecerli(kayitli)) return kayitli;
  } catch {
    /* saklanan okunamadı: yenisi üretilir */
  }
  const yeni = await Anahtar.uret();
  try {
    localStorage.setItem(ANAHTAR_YERI, JSON.stringify(yeni));
  } catch {
    /* saklanamazsa araba her seferinde yeniden sorar */
  }
  return yeni;
}

// ------------------------------------------------------------------ 1 · Tür

function turSec(tur) {
  d.tur = tur;
  bul('#sec-adb').setAttribute('aria-pressed', String(tur === 'adb'));
  bul('#sec-kapali').setAttribute('aria-pressed', String(tur === 'kapali'));
  // ADB açık değilse yol destek merkezinden geçer
  bul('#tur-devam').textContent = tur === 'kapali' ? 'Destek merkezine git' : 'Devam';
}

// ------------------------------------------------------------------ 2 · Hazırlık

function hazirlikCiz() {
  const uygun = UsbTasima.destek() && window.isSecureContext;
  hepsi('[data-kontrol]').forEach((k) => k.setAttribute('aria-pressed', String(d.isaret[Number(k.dataset.kontrol)])));
  const durum = bul('#tarayici-durum');
  durum.hidden = false;
  durum.className = uygun ? 'iyi' : 'kotu';
  durum.textContent = uygun ? 'Şu an kullandığın tarayıcı uygun.' : 'Bu tarayıcı USB’ye bağlanamıyor.';
  bul('#tarayici-uyari').hidden = uygun;
  bul('#hazirlik-destek-dugme').hidden = uygun;
  bul('#hazirlik-devam').disabled = !uygun || !d.isaret.every(Boolean);
}

// ------------------------------------------------------------------ 3 · Bağlan

const BAGLAN = {
  hazir: { cizim: 'hazir', baslik: 'Arabayı bağla', yazi: 'Düğmeye basınca tarayıcı kendi penceresini açar. Orada arabanı seç, sonra “Bağlan”a bas.', dugme: 'Arabayı bağla', onizleme: true, not: true },
  sec: { cizim: 'bekliyor', baslik: 'Arabanı seç', yazi: 'Tarayıcının açtığı pencerede arabanı seç, sonra “Bağlan”a bas. Liste boşsa “İptal”e bas; nedenini birlikte buluruz.', bekleme: 'Seçmeni bekliyorum…', onizleme: true },
  baglaniyor: { cizim: 'bekliyor', baslik: 'Bağlanıyorum', yazi: 'Araba bulundu, bağlantı kuruluyor.', bekleme: 'Birkaç saniye sürer…', geri: 'Vazgeç' },
  onay: { cizim: 'bekliyor', baslik: 'Arabanın ekranına bak', yazi: 'Ekranda “USB hata ayıklamaya izin verilsin mi?” sorusu çıkar. “Her zaman izin ver”i işaretleyip onayla.', bekleme: 'Onayını bekliyorum…', geri: 'Vazgeç' },
  yok: { cizim: 'yok', etiket: 'Uyumlu cihaz bulunamadı', baslik: 'Araba görünmüyor', yazi: 'Tarayıcı arabayı göremedi; araba henüz bağlı değil. Aşağıdaki üç şeye bak, sonra yeniden dene.', dugme: 'Yeniden dene', ipucu: true, destek: true },
  hata: { cizim: 'hata', etiket: 'Olmadı', kirmizi: true, dugme: 'Yeniden dene', destek: true },
};

function baglanDurum(ad, ek = {}) {
  const s = { ...BAGLAN[ad], ...ek };
  d.baglan = ad;
  bul('#cizim').dataset.durum = s.cizim;
  const etiket = bul('#baglan-etiket');
  etiket.hidden = !s.etiket;
  etiket.textContent = s.etiket || '';
  etiket.classList.toggle('kirmizi', !!s.kirmizi);
  bul('#baglan-baslik').textContent = s.baslik;
  bul('#baglan-yazi').textContent = s.yazi;
  const bekleme = bul('#baglan-bekleme');
  bekleme.hidden = !s.bekleme;
  bekleme.textContent = s.bekleme || '';
  const dugme = bul('#baglan-dugme');
  dugme.hidden = !s.dugme;
  dugme.textContent = s.dugme || '';
  bul('#onizleme').hidden = !s.onizleme;
  bul('#onizleme-ust').textContent = ad === 'sec' ? 'Açılan pencere' : 'Açılacak pencere';
  bul('#baglan-not').hidden = !s.not;
  bul('#ipuclari').hidden = !s.ipucu;
  bul('#baglan-destek').hidden = !s.destek;
  bul('#baglan-geri').textContent = s.geri || 'Geri';
  // Dokunmatik cihazlarda tarayıcının seçme penceresi sayfanın üstünü ya da ortasını kaplar: o an için sade sahne
  const sahne = ad === 'sec' && window.matchMedia('(pointer: coarse)').matches;
  document.body.classList.toggle('secim-modu', sahne);
  bul('#secim-panel').hidden = !sahne;
}

/** Hatanın kullanıcıya söylenecek hâli. */
function hataSozu(e) {
  if (e instanceof AdbHata) {
    switch (e.neden) {
      case 'mesgul':
        return { baslik: 'Arabaya bağlanamadım', yazi: 'Araba bulundu ama bağlantı açılmadı. Bilgisayarda arabayı kullanan başka bir program (örneğin adb) varsa kapat. Windows’ta uygun USB sürücüsü de gerekebilir.' };
      case 'onaylanmadi':
        return { baslik: 'Araba onaylamadı', yazi: 'Araba bu cihazı kabul etmedi. Yeniden dene ve arabanın ekranındaki soruyu onayla.' };
      case 'eski-usul-degil':
        return { baslik: 'Bu araba farklı bağlanıyor', yazi: 'Araba başka bir bağlantı türü istiyor; kabloyla kurulum yapılamadı. Destek merkezine git.' };
      case 'zaman':
        return { baslik: 'Araba yanıt vermedi', yazi: 'Kabloyu çıkarıp yeniden tak, sonra yeniden dene.' };
      case 'desteksiz':
        return { baslik: 'Bu tarayıcı uygun değil', yazi: 'Sayfayı Chrome, Edge ya da Opera ile aç.' };
      case 'gonderilemedi':
      case 'reddedildi':
        return { baslik: 'Dosya arabaya yazılamadı', yazi: 'Araba dosyayı kabul etmedi' + (e.message ? ': ' + e.message + '.' : '.') + ' Yeniden dene.' };
      default:
        return { baslik: 'Bağlantı koptu', yazi: 'Kabloyu kontrol et, sonra yeniden dene.' };
    }
  }
  if (e instanceof KurulumHata) {
    switch (e.kod) {
      case 'imza-farkli':
        return { baslik: 'Arabada başka bir Asistan var', yazi: 'Arabadaki Asistan başka bir kaynaktan kurulmuş. Önce arabadan onu kaldır, sonra yeniden dene.' };
      case 'eski-surum':
        return { baslik: 'Arabadaki daha yeni', yazi: 'Arabadaki Asistan bu sürümden daha yeni. Kurulum yapılmadı.' };
      case 'yer-yok':
        return { baslik: 'Arabada yer kalmamış', yazi: 'Arabanın belleğinde yer açıp yeniden dene.' };
      case 'uyumsuz':
        return { baslik: 'Bu araba uyumlu değil', yazi: 'Arabanın sistemi Asistan’la uyumlu değil.' };
      case 'dogrulanamadi':
        return { baslik: 'Kurulumu doğrulayamadım', yazi: 'Kurulum bitmiş olabilir. Arabanın ekranında Asistan’ı açmayı dene; açılmıyorsa yeniden kur.' };
      case 'bilgi-bozuk':
        return { baslik: 'Sürüm bilgisi okunamadı', yazi: 'Sayfayı yenileyip yeniden dene.' };
      default:
        return { baslik: 'Araba kurulumu kabul etmedi', yazi: 'Ayrıntılar bölümünde arabanın söylediği yazıyor. Yeniden dene; olmazsa destek merkezine git.' };
    }
  }
  if (e instanceof ApkHata) return { baslik: 'Kurulum dosyası güvenli değil', yazi: 'Bu dosya Asistan’ın kendi dosyası değil, kurulumu durdurdum. Destek merkezine yaz.' };
  if (e instanceof IndirmeHata) {
    if (e.kod === 'bozuk') return { baslik: 'İndirilen dosya bozuk çıktı', yazi: 'Sayfayı yenileyip yeniden dene.' };
    return { baslik: 'Kurulum dosyası indirilemedi', yazi: 'İnternetini kontrol et, sonra yeniden dene.' };
  }
  return { baslik: 'Bir şey ters gitti', yazi: 'Yeniden dene. Olmazsa destek merkezine git.' };
}

async function birak() {
  const adb = d.adb, t = d.tasima;
  d.adb = null;
  d.tasima = null;
  try {
    if (adb) await adb.kapat();
    else if (t) await t.kapat();
  } catch {
    /* zaten kapalı */
  }
}

async function hataGoster(e) {
  await birak();
  gunluk('Olmadı: ' + (e && (e.neden || e.kod || e.name)) + ' · ' + (e && e.message));
  if (e instanceof KurulumHata && e.ham) gunluk(e.ham);
  cip('yok', 'Bağlı değil');
  if (e instanceof AdbHata && e.neden === 'yok') baglanDurum('yok');
  else baglanDurum('hata', hataSozu(e));
  if (d.ekran !== 'baglan') goster('baglan');
  history.replaceState({ ekran: 'baglan' }, '');
}

async function bagla() {
  if (d.bekliyor || d.kuruyor) return;
  if (!UsbTasima.destek()) {
    baglanDurum('hata', hataSozu(new AdbHata('desteksiz', '')));
    return;
  }
  // Her denemenin bir numarası var: kullanıcı vazgeçerse eski denemeden geç gelen sonuç yok sayılır
  const no = ++d.denemeNo;
  const guncel = () => no === d.denemeNo;
  d.bekliyor = true;
  try {
    let cihaz;
    const bilinen = await UsbTasima.bilinenler().catch(() => []);
    if (bilinen.length === 1) {
      cihaz = bilinen[0];
    } else {
      baglanDurum('sec');
      cip('sec', 'Arabanı seç');
      cihaz = await UsbTasima.sor();
    }
    if (!guncel()) return;
    baglanDurum('baglaniyor');
    cip('baglaniyor', 'Bağlanıyor');
    const t = new UsbTasima(cihaz);
    d.tasima = t;
    await t.ac();
    if (!guncel()) {
      await t.kapat();
      return;
    }
    gunluk('Araba bulundu' + (t.ad ? ': ' + t.ad : ''));
    const adb = new Adb(t);
    const kim = await adb.tanis(await anahtarAl(), {
      soruldu: () => {
        if (!guncel()) return;
        baglanDurum('onay');
        cip('onay', 'Onay bekleniyor');
      },
    });
    if (!guncel()) {
      await adb.kapat();
      return;
    }
    const urun = (kim.match(/ro\.product\.model=([^;]*)/) || [])[1];
    gunluk('Bağlandı' + (urun ? ': ' + urun : ''));
    d.adb = adb;
    cip('bagli', 'Araba bağlı');
    d.bekliyor = false;
    await kurulum();
  } catch (e) {
    if (!guncel()) return;
    d.bekliyor = false;
    await hataGoster(e);
  }
}

/** Süren bağlanma denemesini bırakır (kullanıcı vazgeçti ya da geri döndü). */
async function vazgec() {
  d.denemeNo++;
  d.bekliyor = false;
  await birak();
  cip('yok', 'Bağlı değil');
  baglanDurum('hazir');
}

// ------------------------------------------------------------------ 4 · Kur

const ISLER = ['gonder', 'kur', 'izin', 'son'];

function yuzde(x) {
  const y = Math.max(0, Math.min(100, Math.round(x)));
  bul('#yuzde').textContent = y + '%';
  bul('#cubuk-dolgu').style.width = y + '%';
  bul('#cubuk-ilerleme').setAttribute('aria-valuenow', String(y));
}

function isDurum(simdiki, yazi) {
  const sira = ISLER.indexOf(simdiki);
  hepsi('#isler li').forEach((li) => {
    const i = ISLER.indexOf(li.dataset.is);
    li.dataset.durum = sira < 0 || i > sira ? 'bekliyor' : i === sira ? 'suruyor' : 'bitti';
  });
  if (yazi) bul('#kur-durum').textContent = yazi;
}

function gonderAlt(yazi) {
  const e = bul('#gonder-alt');
  e.hidden = !yazi;
  e.textContent = yazi || '';
}

async function kurulum() {
  d.kuruyor = true;
  git('kur');
  yuzde(0);
  gonderAlt('');
  isDurum('gonder', 'İndiriliyor');
  try {
    const apk = await apkAl((n, t) => {
      yuzde((20 * n) / t);
      gonderAlt(`İndiriliyor: ${mb(n)} / ${mb(t)}\u00a0MB`);
    });
    yuzde(20);
    const sonuc = await kur(d.adb, apk, d.bilgi, {
      gunluk,
      ilerle: ({ adim, oran }) => {
        clearInterval(d.surunme);
        if (adim === 'gonder') {
          isDurum('gonder', 'Gönderiliyor');
          gonderAlt(`Gönderiliyor: ${mb(apk.length * oran)} / ${mb(apk.length)}\u00a0MB`);
          yuzde(20 + 40 * oran);
        } else if (adim === 'kur') {
          isDurum('kur', 'Kuruluyor');
          gonderAlt('');
          yuzde(60);
          // Araba kurarken ara bilgi vermez; çubuk, işin sürdüğü belli olsun diye ağır ağır ilerler
          let y = 60;
          d.surunme = setInterval(() => {
            if (y < 79) yuzde(++y);
          }, 2500);
        } else if (adim === 'izin') {
          isDurum('izin', 'İzinler açılıyor');
          yuzde(80 + 15 * oran);
        } else {
          isDurum('son', 'Son kontroller');
          yuzde(95 + 5 * oran);
        }
      },
    });
    clearInterval(d.surunme);
    yuzde(100);
    hepsi('#isler li').forEach((li) => (li.dataset.durum = 'bitti'));
    bul('#kur-durum').textContent = 'Tamamlandı';
    gunluk('Kurulum tamam: sürüm ' + d.bilgi.surum);
    d.kuruyor = false;
    await birak();
    cip('tamam', 'Kurulum tamam');
    bittiGoster(sonuc.uyarilar);
  } catch (e) {
    clearInterval(d.surunme);
    d.kuruyor = false;
    await hataGoster(e);
  }
}

// ------------------------------------------------------------------ 5 · Bitti

/** Geçmişteki "kuruluyor" adımının yerine yazılır (geri tuşu oraya dönmesin diye). */
function bittiGoster(uyarilar = []) {
  bul('#bitti-uyari').hidden = !uyarilar.length;
  bul('#bitti-uyari-yazi').textContent = uyarilar.length ? 'Açılamayanlar: ' + uyarilar.join(', ') + '. Asistan bunları ilk açılışta kendisi sorar.' : '';
  history.replaceState({ ekran: 'bitti' }, '');
  goster('bitti');
}

async function bastan() {
  await birak();
  d.isaret = [false, false, false];
  turSec('adb');
  cip('yok', 'Bağlı değil');
  baglanDurum('hazir');
  git('tur');
}

// ------------------------------------------------------------------ bağlama

bul('#sec-adb').addEventListener('click', () => turSec('adb'));
bul('#sec-kapali').addEventListener('click', () => turSec('kapali'));
bul('#bul-ac').addEventListener('click', () => git('bul'));
bul('#bul-adb').addEventListener('click', () => {
  turSec('adb');
  git('tur');
});
bul('#bul-kapali').addEventListener('click', () => {
  turSec('kapali');
  git('tur');
});
bul('#tur-devam').addEventListener('click', () => {
  if (d.tur === 'adb') {
    hazirlikCiz();
    git('hazirlik');
  } else {
    location.assign(DESTEK);
  }
});
for (const k of hepsi('[data-kontrol]')) {
  k.addEventListener('click', () => {
    const i = Number(k.dataset.kontrol);
    d.isaret[i] = !d.isaret[i];
    hazirlikCiz();
  });
}
bul('#hazirlik-devam').addEventListener('click', () => {
  baglanDurum('hazir');
  git('baglan');
});
bul('#baglan-dugme').addEventListener('click', bagla);
bul('#baglan-geri').addEventListener('click', async () => {
  if (d.bekliyor) {
    await vazgec();
    return;
  }
  hazirlikCiz();
  git('hazirlik');
});
bul('#bastan').addEventListener('click', bastan);
for (const g of hepsi('[data-git]')) g.addEventListener('click', () => git(g.dataset.git));
bul('#kopyala').addEventListener('click', async () => {
  const dugme = bul('#kopyala');
  try {
    await navigator.clipboard.writeText(satirlar.join('\n'));
    dugme.textContent = 'Kopyalandı';
  } catch {
    const secim = getSelection();
    secim.selectAllChildren(bul('#gunluk'));
    dugme.textContent = 'Seçildi, kopyalayabilirsin';
  }
  setTimeout(() => (dugme.textContent = 'Kopyala'), 2500);
});

// Tarayıcının geri tuşu: bir önceki adım. Kurulum sürerken yerinde kalır.
window.addEventListener('popstate', async (e) => {
  if (d.kuruyor) {
    history.pushState({ ekran: 'kur' }, '');
    return;
  }
  let hedef = (e.state && e.state.ekran) || 'tur';
  if (!GERI_DONULUR.has(hedef)) hedef = 'tur';
  if (d.bekliyor || d.adb || d.tasima) await vazgec();
  if (hedef === 'hazirlik') hazirlikCiz();
  if (hedef === 'baglan') baglanDurum('hazir');
  goster(hedef);
});
window.addEventListener('beforeunload', (e) => {
  if (d.kuruyor) {
    e.preventDefault();
    e.returnValue = '';
  }
});
if (UsbTasima.destek()) {
  navigator.usb.addEventListener('disconnect', (e) => {
    if (d.tasima && e.device === d.tasima.cihaz) gunluk('Kablo çıkarıldı ya da araba bağlantıyı kesti');
  });
}

history.replaceState({ ekran: 'tur' }, '');
turSec('adb');
baglanDurum('hazir');
bilgiAl()
  .then((b) => {
    bul('#surum-yazi').textContent = 'Kurulacak sürüm: ' + b.surum;
    bul('#surum-notlar').textContent = b.notlar;
    bul('#surum-yeni').hidden = !b.notlar;
    bul('#surum-satiri').hidden = false;
  })
  .catch(() => {}); // kurulumda yeniden denenir, hata orada gösterilir
