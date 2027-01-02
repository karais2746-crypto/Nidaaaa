// "Uygulamalara izin ver" sayfasının davranışı: arabaya bağlan, uygulamayı seç, panelde seçili izinleri ver, sonucu göster.
import { Adb, Anahtar, UsbTasima, AdbHata } from './adb.js';
import { izinSecimi } from './arka.js?v=12';
import { YOL_ADI } from './izin-listesi.js?v=12';
import { arabaBilgisi, uygulamalar, durumOku, planla, ver, IzinHata } from './izin-ver.js?v=13';

const bul = (s) => document.querySelector(s);
const hepsi = (s) => [...document.querySelectorAll(s)];

const SIRA = { baglan: 0, uygulama: 1, izinler: 2, sonuc: 3 };
const ANAHTAR_YERI = 'asistan.kurulum.anahtar'; // kurulum portalıyla ortak: araba bu tarayıcıyı bir kez onayladıysa yeniden sormaz
const ADLAR = { 'com.asistan.kokpit': 'Asistan', 'com.kadran.app': 'Kadran', 'app.revanced.android.gms': 'microG Services', 'com.google.android.gms': 'Google Play Hizmetleri' };

const d = {
  ekran: 'baglan',
  adb: null,
  tasima: null,
  bekliyor: false, // bağlanma sürüyor
  veriyor: false, // izinler veriliyor
  denemeNo: 0,
  arac: null,
  paketler: [],
  paket: '',
  plan: null,
  secim: null, // { durum: var | yok | hata, secili: Set }
  secimSozu: null,
  isaretli: new Set(),
};

// ------------------------------------------------------------------ ortak

function el(ad, sinif, yazi) {
  const e = document.createElement(ad);
  if (sinif) e.className = sinif;
  if (yazi !== undefined) e.textContent = yazi;
  return e;
}
const adi = (paket) => ADLAR[paket] || paket;
/** Aramada büyük-küçük harf ve Türkçe harf farkı gözetilmez. */
const sade = (s) => s.toLocaleLowerCase('tr').replace(/[ıİ]/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');
const tik = () => bul('#tik').content.cloneNode(true);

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

/** Paneldeki seçim. Hiç kaydedilmediyse "yok", okunamadıysa "hata" (yeniden denenebilir). */
function secimAl() {
  d.secimSozu ||= izinSecimi()
    .then((k) => (k && Array.isArray(k.secili) ? { durum: 'var', secili: new Set(k.secili.filter((x) => typeof x === 'string')) } : { durum: 'yok', secili: new Set() }))
    .catch(() => {
      d.secimSozu = null;
      return { durum: 'hata', secili: new Set() };
    });
  return d.secimSozu;
}

// ------------------------------------------------------------------ 1 · Bağlan

const BAGLAN = {
  hazir: { cizim: 'hazir', baslik: 'Arabayı bağla', yazi: 'Düğmeye basınca tarayıcı kendi penceresini açar. Orada arabanı seç, sonra “Bağlan”a bas.', dugme: 'Arabayı bağla' },
  sec: { cizim: 'bekliyor', baslik: 'Arabanı seç', yazi: 'Tarayıcının açtığı pencerede arabanı seç, sonra “Bağlan”a bas. Liste boşsa “İptal”e bas.', bekleme: 'Seçmeni bekliyorum…', vazgec: true },
  baglaniyor: { cizim: 'bekliyor', baslik: 'Bağlanıyorum', yazi: 'Araba bulundu, bağlantı kuruluyor.', bekleme: 'Birkaç saniye sürer…', vazgec: true },
  onay: { cizim: 'bekliyor', baslik: 'Arabanın ekranına bak', yazi: 'Ekranda “USB hata ayıklamaya izin verilsin mi?” sorusu çıkar. “Her zaman izin ver”i işaretleyip onayla.', bekleme: 'Onayını bekliyorum…', vazgec: true },
  okunuyor: { cizim: 'bekliyor', baslik: 'Uygulamalar okunuyor', yazi: 'Arabada kurulu uygulamalara bakıyorum.', bekleme: 'Birkaç saniye sürer…' },
  yok: { cizim: 'yok', etiket: 'Uyumlu cihaz bulunamadı', baslik: 'Araba görünmüyor', yazi: 'Tarayıcı arabayı göremedi; araba henüz bağlı değil. Aşağıdaki üç şeye bak, sonra yeniden dene.', dugme: 'Yeniden dene', ipucu: true },
  hata: { cizim: 'hata', etiket: 'Olmadı', kirmizi: true, dugme: 'Yeniden dene' },
};

function baglanDurum(ad, ek = {}) {
  const s = { ...BAGLAN[ad], ...ek };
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
  bul('#baglan-vazgec').hidden = !s.vazgec;
  bul('#ipuclari').hidden = !s.ipucu;
}

/** Hatanın kullanıcıya söylenecek hâli. */
function hataSozu(e) {
  if (e instanceof AdbHata) {
    switch (e.neden) {
      case 'mesgul':
        return { baslik: 'Arabaya bağlanamadım', yazi: 'Araba bulundu ama bağlantı açılmadı. Bilgisayarda arabayı kullanan başka bir program (örneğin adb) varsa kapat.' };
      case 'onaylanmadi':
        return { baslik: 'Araba onaylamadı', yazi: 'Araba bu cihazı kabul etmedi. Yeniden dene ve arabanın ekranındaki soruyu onayla.' };
      case 'eski-usul-degil':
        return { baslik: 'Bu araba farklı bağlanıyor', yazi: 'Araba başka bir bağlantı türü istiyor; kabloyla izin verilemedi. Destek merkezine git.' };
      case 'zaman':
        return { baslik: 'Araba yanıt vermedi', yazi: 'Kabloyu çıkarıp yeniden tak, sonra yeniden dene.' };
      case 'desteksiz':
        return { baslik: 'Bu tarayıcı uygun değil', yazi: 'Sayfayı Chrome, Edge ya da Opera ile aç.' };
      default:
        return { baslik: 'Bağlantı koptu', yazi: 'Kabloyu kontrol et, sonra yeniden dene.' };
    }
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
  d.bekliyor = false;
  d.veriyor = false;
  await birak();
  gunluk('Olmadı: ' + (e && (e.neden || e.name)) + ' · ' + (e && e.message));
  cip('yok', 'Bağlı değil');
  if (e instanceof AdbHata && e.neden === 'yok') baglanDurum('yok');
  else baglanDurum('hata', hataSozu(e));
  if (d.ekran !== 'baglan') goster('baglan');
  history.replaceState({ ekran: 'baglan' }, '');
}

async function bagla() {
  if (d.bekliyor || d.veriyor) return;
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
    baglanDurum('okunuyor');
    d.arac = await arabaBilgisi(adb);
    gunluk(`Araba: Android SDK ${d.arac.sdk || '?'}, kullanıcı ${d.arac.kullanici}`);
    d.paketler = await uygulamalar(adb, d.arac);
    if (!guncel()) return;
    d.bekliyor = false;
    secimAl(); // paneldeki seçim arka planda okunmaya başlar
    uygCiz();
    git('uygulama');
  } catch (e) {
    if (!guncel()) return;
    await hataGoster(e);
  }
}

/** Süren bağlanma denemesini ya da açık bağlantıyı bırakır. */
async function vazgec() {
  d.denemeNo++;
  d.bekliyor = false;
  await birak();
  cip('yok', 'Bağlı değil');
  baglanDurum('hazir');
}

// ------------------------------------------------------------------ 2 · Uygulama

function uygCiz() {
  const aranan = sade(bul('#uyg-ara').value.trim());
  const liste = bul('#uyg-liste');
  liste.textContent = '';
  // Asistan en üstte, öbürleri ada göre
  const sirali = [...d.paketler].sort((a, b) => (a === 'com.asistan.kokpit' ? -1 : b === 'com.asistan.kokpit' ? 1 : adi(a).localeCompare(adi(b), 'tr')));
  let n = 0;
  for (const p of sirali) {
    if (aranan && !sade(p + ' ' + adi(p)).includes(aranan)) continue;
    n++;
    const li = el('li');
    const b = el('button', 'uyg');
    b.type = 'button';
    b.dataset.paket = p;
    const yazi = el('span', 'yazi');
    if (ADLAR[p]) yazi.append(el('b', '', ADLAR[p]));
    yazi.append(el('span', 'paket', p));
    b.append(el('span', 'harf', adi(p).replace(/^(com|org|net|app|io|ru|de)\./, '').charAt(0).toLocaleUpperCase('tr')), yazi, el('span', 'ok', '›'));
    b.addEventListener('click', () => uygSec(p, b));
    li.append(b);
    liste.append(li);
  }
  const bos = bul('#uyg-bos');
  bos.hidden = n > 0;
  bos.textContent = d.paketler.length ? 'Aradığın uygulama listede yok.' : 'Arabada sonradan kurulmuş uygulama bulunamadı.';
}

async function uygSec(paket, dugme) {
  if (d.bekliyor || d.veriyor || !d.adb) return;
  d.bekliyor = true;
  bul('#uyg-hata').hidden = true;
  for (const b of hepsi('.uyg')) b.disabled = true;
  if (dugme) dugme.querySelector('.ok').textContent = '…';
  try {
    const [durum, secim] = await Promise.all([durumOku(d.adb, paket, d.arac), secimAl()]);
    d.paket = paket;
    d.durum = durum;
    d.secim = secim;
    d.plan = planla(durum, d.arac, secim.secili);
    d.isaretli = new Set(d.plan.satirlar.filter((s) => s.hal === 'verilecek').map((s) => s.x.k));
    gunluk(`${paket}: ${durum.istenen.size} izin istiyor`);
    d.bekliyor = false;
    izinCiz();
    git('izinler');
  } catch (e) {
    d.bekliyor = false;
    if (e instanceof IzinHata) {
      // Uygulama bu arada kaldırılmış olabilir: liste yenilenir
      try {
        d.paketler = await uygulamalar(d.adb, d.arac);
      } catch (e2) {
        await hataGoster(e2);
        return;
      }
      uygCiz();
      const h = bul('#uyg-hata');
      h.textContent = 'Bu uygulama arabada bulunamadı. Listeyi yeniledim.';
      h.hidden = false;
      return;
    }
    await hataGoster(e);
  }
}

// ------------------------------------------------------------------ 3 · İzinler

const HAL_SOZU = { var: 'Zaten açık', kapali: 'Panelde kapalı' };

function izinSatiri({ x, hal }) {
  const secilir = hal === 'verilecek';
  const s = el(secilir ? 'button' : 'div', 'kontrol' + (secilir ? '' : ' sabit'));
  s.dataset.k = x.k;
  s.dataset.hal = hal;
  if (secilir) {
    s.type = 'button';
    s.setAttribute('aria-pressed', String(d.isaretli.has(x.k)));
    s.addEventListener('click', () => {
      if (d.isaretli.has(x.k)) d.isaretli.delete(x.k);
      else d.isaretli.add(x.k);
      s.setAttribute('aria-pressed', String(d.isaretli.has(x.k)));
      verDugmesi();
    });
  }
  const kutu = el('span', 'kutu');
  kutu.setAttribute('aria-hidden', 'true');
  kutu.append(tik());
  const yazi = el('span', 'yazi');
  const etiketler = el('span', 'etiketler');
  etiketler.append(el('span', 'izin-yol yol-' + x.yol, YOL_ADI[x.yol]));
  if (x.dikkat) etiketler.append(el('span', 'izin-dikkat', 'Geniş yetki'));
  if (!secilir) etiketler.append(el('span', 'izin-hal ' + hal, HAL_SOZU[hal]));
  yazi.append(el('b', '', x.tr), etiketler, el('span', '', x.ne));
  s.append(kutu, yazi);
  return s;
}

function verDugmesi() {
  const n = d.isaretli.size;
  const b = bul('#izin-ver');
  b.disabled = n === 0;
  b.textContent = n ? `Seçili ${n} izni ver` : 'İzin ver';
}

function izinCiz() {
  const { satirlar: plan, obur } = d.plan;
  bul('#izin-baslik').textContent = adi(d.paket);
  const paket = bul('#izin-paket');
  paket.textContent = d.paket;
  paket.hidden = !ADLAR[d.paket];
  const say = (hal) => plan.filter((s) => s.hal === hal).length;
  const parcalar = [];
  if (say('verilecek')) parcalar.push(`${say('verilecek')} tanesi verilecek`);
  if (say('var')) parcalar.push(`${say('var')} tanesi zaten açık`);
  if (say('kapali')) parcalar.push(`${say('kapali')} tanesi panelde kapalı`);
  bul('#izin-alt').textContent = `Bu uygulamaya buradan verilebilen ${plan.length} izin var: ${parcalar.join(', ')}.`;

  const uyari = bul('#secim-uyari');
  uyari.hidden = d.secim.durum === 'var';
  bul('#secim-yeniden').hidden = d.secim.durum !== 'hata';
  if (d.secim.durum === 'yok') {
    bul('#secim-uyari-baslik').textContent = 'Panelde henüz izin seçimi kaydedilmemiş.';
    bul('#secim-uyari-yazi').textContent = 'Yönetici panelinde İzin ve Yetkiler’de seçim kaydedilince burada verilecekler çıkar.';
  } else if (d.secim.durum === 'hata') {
    bul('#secim-uyari-baslik').textContent = 'Paneldeki seçim okunamadı.';
    bul('#secim-uyari-yazi').textContent = 'İnternetini kontrol et. ';
  }

  const liste = bul('#izin-liste');
  liste.textContent = '';
  // önce verilecekler, sonra zaten açık olanlar, en sonda panelde kapalılar
  for (const hal of ['verilecek', 'var', 'kapali']) for (const s of plan.filter((y) => y.hal === hal)) liste.append(izinSatiri(s));

  bul('#obur').hidden = obur.length === 0;
  bul('#obur').open = false;
  bul('#obur-ozet').textContent = `Uygulamanın istediği öbür ${obur.length} izin`;
  const ol = bul('#obur-liste');
  ol.textContent = '';
  for (const o of obur) {
    const li = el('li');
    li.append(el('code', 'izin-ad', o.ad.replace('android.permission.', '')), el('span', 'izin-hal', o.x ? (o.surum ? `Android ${o.x.surum}+ ister` : YOL_ADI[o.x.yol]) : o.verili ? 'verilmiş' : 'listede yok'));
    ol.append(li);
  }
  verDugmesi();
}

/** Geniş yetkiler için ayrıca sorar. Dönen: devam edilsin mi. */
function onayla(genis) {
  const kutu = bul('#onay');
  const l = bul('#onay-liste');
  l.textContent = '';
  for (const x of genis) l.append(el('li', '', x.tr));
  return new Promise((tamam) => {
    const bitir = (sonuc) => {
      bul('#onay-ver').removeEventListener('click', evet);
      bul('#onay-vazgec').removeEventListener('click', hayir);
      kutu.removeEventListener('cancel', hayir);
      if (kutu.open) kutu.close();
      tamam(sonuc);
    };
    const evet = () => bitir(true);
    const hayir = () => bitir(false);
    bul('#onay-ver').addEventListener('click', evet);
    bul('#onay-vazgec').addEventListener('click', hayir);
    kutu.addEventListener('cancel', hayir);
    kutu.showModal();
  });
}

// ------------------------------------------------------------------ 4 · Sonuç

function yuzde(x) {
  const y = Math.max(0, Math.min(100, Math.round(x)));
  bul('#yuzde').textContent = y + '%';
  bul('#cubuk-dolgu').style.width = y + '%';
  bul('#cubuk-ilerleme').setAttribute('aria-valuenow', String(y));
}

const SONUC_SOZU = { verildi: 'Verildi', vardi: 'Zaten açıktı' };

async function verBasla() {
  if (d.veriyor || d.bekliyor || !d.adb || !d.isaretli.size) return;
  const secilen = d.plan.satirlar.filter((s) => s.hal === 'verilecek' && d.isaretli.has(s.x.k)).map((s) => s.x);
  const genis = secilen.filter((x) => x.dikkat);
  if (genis.length && !(await onayla(genis))) return;
  d.veriyor = true;
  bul('#sonuc-baslik').textContent = 'İzinler veriliyor';
  bul('#sonuc-alt').textContent = 'Kabloyu çıkarma, bu sayfayı kapatma.';
  bul('#sonuc-ilerleme').hidden = false;
  bul('#sonuc-liste').textContent = '';
  bul('#sonuc-dugmeler').hidden = true;
  bul('#sonuc-durum').textContent = 'Başlıyor';
  yuzde(0);
  git('sonuc');
  gunluk(`${d.paket}: ${secilen.length} izin veriliyor`);
  try {
    const sonuc = await ver(d.adb, d.paket, secilen.map((x) => x.k), d.arac, {
      izinli: d.secim.secili,
      gunluk,
      ilerle: ({ sira, toplam, x }) => {
        bul('#sonuc-durum').textContent = `${sira} / ${toplam}: ${x.tr}`;
        yuzde((100 * (sira - 1)) / toplam);
      },
    });
    yuzde(100);
    d.veriyor = false;
    sonucCiz(sonuc);
  } catch (e) {
    await hataGoster(e);
  }
}

function sonucCiz(sonuc) {
  const verilen = sonuc.filter((s) => s.sonuc === 'verildi').length, olmayan = sonuc.filter((s) => s.sonuc === 'olmadi').length;
  bul('#sonuc-ilerleme').hidden = true;
  bul('#sonuc-baslik').textContent = !olmayan ? 'İzinler verildi' : verilen ? 'Bazı izinler verilemedi' : 'İzinler verilemedi';
  bul('#sonuc-alt').textContent = `${adi(d.paket)}: ${verilen} izin verildi` + (olmayan ? `, ${olmayan} tanesi verilemedi.` : '.');
  const l = bul('#sonuc-liste');
  l.textContent = '';
  for (const s of sonuc) {
    const li = el('li');
    li.dataset.sonuc = s.sonuc;
    li.dataset.k = s.x.k;
    const im = el('span', 'im', s.sonuc === 'olmadi' ? '!' : '');
    im.setAttribute('aria-hidden', 'true');
    if (s.sonuc !== 'olmadi') im.append(tik());
    const yazi = el('span', 'yazi');
    yazi.append(el('b', '', s.x.tr), el('span', '', s.sonuc === 'olmadi' ? 'Verilemedi. ' + s.neden : SONUC_SOZU[s.sonuc]));
    li.append(im, yazi);
    l.append(li);
  }
  gunluk(`Bitti: ${verilen} verildi, ${olmayan} verilemedi`);
  bul('#sonuc-dugmeler').hidden = false;
  history.replaceState({ ekran: 'sonuc' }, '');
  bul('#sonuc-baslik').focus({ preventScroll: true });
}

// ------------------------------------------------------------------ bağlama

bul('#baglan-dugme').addEventListener('click', bagla);
bul('#baglan-vazgec').addEventListener('click', vazgec);
bul('#uyg-ara').addEventListener('input', uygCiz);
bul('#uyg-kes').addEventListener('click', async () => {
  await vazgec();
  goster('baglan');
  history.replaceState({ ekran: 'baglan' }, '');
});
bul('#izin-geri').addEventListener('click', () => {
  uygCiz();
  goster('uygulama');
  history.replaceState({ ekran: 'uygulama' }, '');
});
bul('#izin-ver').addEventListener('click', verBasla);
bul('#secim-yeniden').addEventListener('click', async () => {
  d.secim = await secimAl();
  d.plan = planla(d.durum, d.arac, d.secim.secili);
  d.isaretli = new Set(d.plan.satirlar.filter((s) => s.hal === 'verilecek').map((s) => s.x.k));
  izinCiz();
});
bul('#baska').addEventListener('click', async () => {
  if (!d.adb) return;
  try {
    d.paketler = await uygulamalar(d.adb, d.arac);
  } catch (e) {
    await hataGoster(e);
    return;
  }
  uygCiz();
  goster('uygulama');
  history.replaceState({ ekran: 'uygulama' }, '');
});
bul('#bitir').addEventListener('click', async () => {
  await vazgec();
  goster('baglan');
  history.replaceState({ ekran: 'baglan' }, '');
});
bul('#kopyala').addEventListener('click', async () => {
  const dugme = bul('#kopyala');
  try {
    await navigator.clipboard.writeText(satirlar.join('\n'));
    dugme.textContent = 'Kopyalandı';
  } catch {
    getSelection().selectAllChildren(bul('#gunluk'));
    dugme.textContent = 'Seçildi, kopyalayabilirsin';
  }
  setTimeout(() => (dugme.textContent = 'Kopyala'), 2500);
});

// Tarayıcının geri tuşu: bir önceki adım. İzinler verilirken yerinde kalır.
window.addEventListener('popstate', async (e) => {
  if (d.veriyor) {
    history.pushState({ ekran: 'sonuc' }, '');
    return;
  }
  let hedef = (e.state && e.state.ekran) || 'baglan';
  if (hedef === 'izinler' || hedef === 'sonuc') hedef = 'uygulama';
  if (hedef === 'uygulama' && !d.adb) hedef = 'baglan';
  if (hedef === 'baglan' && (d.bekliyor || d.adb || d.tasima)) await vazgec();
  if (hedef === 'uygulama') uygCiz();
  goster(hedef);
});
window.addEventListener('beforeunload', (e) => {
  if (d.veriyor) {
    e.preventDefault();
    e.returnValue = '';
  }
});
if (UsbTasima.destek()) {
  navigator.usb.addEventListener('disconnect', (e) => {
    if (d.tasima && e.device === d.tasima.cihaz) gunluk('Kablo çıkarıldı ya da araba bağlantıyı kesti');
  });
}

history.replaceState({ ekran: 'baglan' }, '');
baglanDurum('hazir');
const uygun = UsbTasima.destek() && window.isSecureContext;
bul('#tarayici-uyari').hidden = uygun;
bul('#baglan-dugme').disabled = !uygun;
