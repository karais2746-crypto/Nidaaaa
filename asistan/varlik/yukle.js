// Dosya yükleme sayfası: arabadaki QR ile açılır, seçilen dosyaları şifreleyip arabanın deposuna yollar. Asıl iş depo.js'te.
import { anahtarlar, oturumBak, dosyaYukle, vazgec, parcaIndir, parcaSil, cagir, denemeDosyasi, DepoHata, EN_BUYUK, PARCA } from './depo.js?v=11';

const $ = (s) => document.querySelector(s);
const SINAMA = new URLSearchParams(location.search).get('sinama') === '1';
const NEDEN = {
  'oturum-bitti': 'Kodun süresi dolmuş. Arabadaki ekrandan yeni kodu okut.',
  'cok-buyuk': 'Dosya 300 MB’tan büyük.',
  bos: 'Dosya boş.',
  'cok-dosya': 'Bu kodla en çok 20 dosya gönderilir. Arabada yeni kod al.',
  'cihaz-dolu': 'Arabada indirilmeyi bekleyen dosyalar çok yer tutuyor. Önce onları arabada indir ya da sil.',
  'depo-dolu': 'Depo şu an dolu. Biraz sonra yeniden dene.',
  'cok-istek': 'Çok sık denendi. Biraz sonra yeniden dene.',
  ag: 'İnternet bağlantısı kesildi.',
  sunucu: 'Sunucuya ulaşılamadı.',
  'yetki-yok': 'Yükleme durdu: dosya arabadan silinmiş ya da süresi dolmuş.',
  eksik: 'Dosyanın bir parçası yerine ulaşmadı.',
};

let oturum = null;
let gecerli = false;
let kalanBitis = 0;
let sira = Promise.resolve();
let calisan = 0;
let uyanik = null;
const satirlar = new Map(); // sunucudaki kimlik → satır
const hepsi = [];

function hal(ad) {
  for (const e of document.querySelectorAll('[data-hal]')) e.hidden = e.dataset.hal !== ad;
  for (const e of document.querySelectorAll('[data-hal-ek]')) e.hidden = e.dataset.halEk !== ad;
  const b = document.querySelector(`[data-hal="${ad}"] h1`);
  if (b) b.focus({ preventScroll: true });
}

const duyur = (s) => { $('#duyuru').textContent = s; };

export function boyYaz(n) {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0).replace('.', ',') + ' KB';
  if (n < 1024 * 1024 * 1024) return (n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',') + ' MB';
  return (n / 1073741824).toFixed(2).replace('.', ',') + ' GB';
}

function sureYaz(sn) {
  const d = Math.floor(sn / 60), s = sn % 60;
  return `${d}:${String(s).padStart(2, '0')}`;
}

// ------------------------------------------------------------------ oturum

async function yokla() {
  let y;
  try {
    y = await oturumBak(oturum.kod);
  } catch (e) {
    return e instanceof DepoHata ? e.kod : 'sunucu';
  }
  gecerli = y.gecerli;
  kalanBitis = Date.now() + y.kalan * 1000;
  for (const d of y.dosyalar) {
    const s = satirlar.get(d.id);
    if (!s) continue;
    if (d.durum === 'indirildi' && s.durum !== 'indi') durum(s, 'indi');
    else if (d.durum === 'silindi' && (s.durum === 'yuklendi' || s.durum === 'indi')) durum(s, 'silindi');
  }
  return null;
}

function kalanCiz() {
  const sn = Math.max(0, Math.round((kalanBitis - Date.now()) / 1000));
  $('#kalan').textContent = gecerli && sn > 0 ? `Kod ${sureYaz(sn)} daha geçerli` : '';
  if ((!gecerli || sn <= 0) && !document.querySelector('[data-hal="hazir"]').hidden) {
    gecerli = false;
    hal('bitti');
  }
}

async function basla() {
  hal('yukleniyor');
  const gizli = location.hash.replace(/^#/, '');
  if (!gizli) return hal('kod-yok');
  if (!window.isSecureContext || !window.crypto || !crypto.subtle) {
    $('#hata-yazi').textContent = 'Bu tarayıcı dosyayı şifreleyemiyor. Telefonunun kendi tarayıcısını (Chrome ya da Safari) dene.';
    return hal('hata');
  }
  try {
    oturum = await anahtarlar(gizli);
  } catch {
    return hal('kod-yok');
  }
  const h = await yokla();
  if (h) {
    $('#hata-yazi').textContent = h === 'ag' ? 'İnternet bağlantını kontrol edip yeniden dene.' : 'Sunucu şu an yanıt vermiyor. Biraz sonra yeniden dene.';
    return hal('hata');
  }
  hal(gecerli ? 'hazir' : 'bitti');
  kalanCiz();
}

setInterval(() => {
  if (oturum && !document.hidden) yokla().then(kalanCiz);
}, 4000);
setInterval(() => oturum && kalanCiz(), 1000);
document.addEventListener('visibilitychange', () => {
  if (oturum && !document.hidden) yokla().then(kalanCiz);
});
window.addEventListener('hashchange', () => location.reload());

// ------------------------------------------------------------------ satırlar

const YAZI = {
  sirada: 'Sırada',
  yuklendi: 'Yüklendi · araba indirecek',
  indi: 'Arabaya indi',
  silindi: 'Arabada silindi',
  iptal: 'Vazgeçildi',
};

function satirKur(dosya) {
  const li = document.createElement('li');
  li.className = 'yukle-satir';
  li.innerHTML = '<div class="satir-ust"><span class="ad"></span><span class="boy"></span></div><div class="cubuk" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div></div></div>'
    + '<div class="satir-alt"><span class="durum"></span><button type="button" class="yazi-dugme"></button></div>';
  li.querySelector('.ad').textContent = dosya.name;
  li.querySelector('.boy').textContent = boyYaz(dosya.size);
  const s = { li, dosya, durum: '', iptal: false, sunucu: null };
  li.querySelector('button').addEventListener('click', () => dugme(s));
  $('#dosyalar').append(li);
  $('#liste-kart').hidden = false;
  hepsi.push(s);
  durum(s, 'sirada');
  return s;
}

function durum(s, ad, ek) {
  s.durum = ad;
  s.li.dataset.durum = ad;
  const yazi = s.li.querySelector('.durum'), dugmeEl = s.li.querySelector('button'), cubuk = s.li.querySelector('.cubuk');
  yazi.textContent = ad === 'olmadi' ? 'Olmadı: ' + ek : ad === 'yukleniyor' ? ek : ad === 'dogrulandi' ? 'Deneme başarılı: gönderildi, geri okundu, silindi' : YAZI[ad];
  dugmeEl.textContent = ad === 'sirada' || ad === 'yukleniyor' ? 'Vazgeç' : ad === 'yuklendi' ? 'Sil' : ad === 'olmadi' ? 'Yeniden dene' : '';
  dugmeEl.hidden = dugmeEl.textContent === '';
  cubuk.hidden = !(ad === 'sirada' || ad === 'yukleniyor');
  if (ad !== 'yukleniyor') duyur(`${s.dosya.name}: ${yazi.textContent}`);
  notCiz();
}

function notCiz() {
  const suren = hepsi.some((s) => s.durum === 'sirada' || s.durum === 'yukleniyor');
  $('#liste-not').textContent = suren ? 'Yükleme bitene kadar bu sayfayı açık tut.' : 'Yüklenenler arabada Web Yönetim Merkezi’ndeki Uygulama Depo bölümünde görünür.';
}

async function dugme(s) {
  if (s.durum === 'sirada' || s.durum === 'yukleniyor') {
    s.iptal = true;
    if (s.durum === 'sirada') durum(s, 'iptal');
  } else if (s.durum === 'yuklendi' && s.sunucu) {
    s.li.querySelector('button').disabled = true;
    try {
      await vazgec(oturum, s.sunucu);
      durum(s, 'iptal');
    } catch {
      /* bir sonraki yoklamada gerçek durum yazılır */
    }
    s.li.querySelector('button').disabled = false;
  } else if (s.durum === 'olmadi') {
    s.iptal = false;
    durum(s, 'sirada');
    kuyruga(s);
  }
}

// ------------------------------------------------------------------ yükleme

function xhrGonder(adres, basliklar, govde, ilerleme, iptal) {
  return new Promise((coz, red) => {
    const x = new XMLHttpRequest();
    x.open('POST', adres);
    for (const [k, v] of Object.entries(basliklar)) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => {
      if (iptal && iptal()) return x.abort();
      if (e.lengthComputable) ilerleme(e.loaded / e.total);
    };
    x.onload = () => coz({ durum: x.status, govde: x.responseText });
    x.onerror = () => red(new TypeError('ağ'));
    x.onabort = () => red(new DepoHata('iptal'));
    x.send(govde);
  });
}

async function uyanikTut(ac) {
  try {
    if (ac && !uyanik && navigator.wakeLock) uyanik = await navigator.wakeLock.request('screen');
    if (!ac && uyanik) {
      await uyanik.release();
      uyanik = null;
    }
  } catch {
    uyanik = null; /* ekran kararırsa yükleme tarayıcıya kalır */
  }
}

function kuyruga(s) {
  calisan++;
  uyanikTut(true);
  sira = sira.then(() => yukle(s)).finally(() => {
    if (--calisan === 0) uyanikTut(false);
  });
}

async function yukle(s) {
  if (s.iptal) return durum(s, 'iptal');
  const cubuk = s.li.querySelector('.cubuk'), ic = cubuk.firstElementChild;
  durum(s, 'yukleniyor', 'Şifreleniyor ve yükleniyor…');
  try {
    const y = await dosyaYukle(oturum, s.dosya, {
      gonder: xhrGonder,
      iptal: () => s.iptal,
      ilerleme: (i) => {
        if (i.id && !s.sunucu) {
          s.sunucu = { id: i.id, yol: i.yol, parca: i.parca };
          satirlar.set(i.id, s);
        }
        const yuzde = Math.min(100, Math.floor((i.giden / i.boy) * 100));
        ic.style.width = yuzde + '%';
        cubuk.setAttribute('aria-valuenow', String(yuzde));
        if (s.durum === 'yukleniyor') s.li.querySelector('.durum').textContent = `Yükleniyor… %${yuzde} · ${boyYaz(i.giden)} / ${boyYaz(i.boy)}`;
      },
    });
    s.sunucu = { ...y };
    satirlar.set(y.id, s);
    if (s.iptal) {
      // Son parça giderken vazgeçildi: dosya arabaya hiç görünmeden geri alınır
      await vazgec(oturum, s.sunucu).catch(() => {});
      return durum(s, 'iptal');
    }
    durum(s, 'yuklendi');
    if (SINAMA && s.dosya.veri) await dogrula(s);
  } catch (e) {
    const kod = e instanceof DepoHata ? e.kod : 'sunucu';
    if (kod === 'iptal') return durum(s, 'iptal');
    if (kod === 'oturum-bitti') {
      gecerli = false;
      kalanCiz();
    }
    durum(s, 'olmadi', NEDEN[kod] || 'Beklenmeyen bir sorun çıktı.');
  }
}

/**
 * Yalnız ?sinama=1 ile (kurulumu sınarken; arabasız): gönderilen deneme dosyasını arabanın yapacağı gibi depodan geri okuyup çözer,
 * özgünüyle karşılaştırır, sonra dosyadan vazgeçip parçalarını arabanın sildiği yoldan tek tek siler. Depoda iz bırakmaz.
 */
async function dogrula(s) {
  let asama = 'geri okunamadı';
  try {
    for (let no = 0; no < s.sunucu.parca; no++) {
      const p = await parcaIndir(oturum, s.sunucu, no), o = s.dosya.veri.subarray(no * PARCA, Math.min(s.dosya.size, (no + 1) * PARCA));
      if (p.length !== o.length || p.some((b, i) => b !== o[i])) throw new Error('fark');
    }
    asama = 'silinemedi';
    if (!(await cagir('depo_dosya_vazgec', { p_kod: oturum.kod, p_dosya: s.sunucu.id }))) throw new Error('vazgeç');
    for (let no = 0; no < s.sunucu.parca; no++) if (!(await parcaSil(s.sunucu, no))) throw new Error('sil');
    durum(s, 'dogrulandi');
  } catch {
    durum(s, 'olmadi', `Deneme dosyası ${asama}.`);
  }
}

function ekle(dosyalar) {
  for (const d of dosyalar) {
    const s = satirKur(d);
    if (d.size > EN_BUYUK) durum(s, 'olmadi', NEDEN['cok-buyuk']);
    else if (d.size < 1) durum(s, 'olmadi', NEDEN.bos);
    else kuyruga(s);
  }
  for (const s of hepsi) if (s.durum === 'olmadi' && (s.dosya.size > EN_BUYUK || s.dosya.size < 1)) s.li.querySelector('button').hidden = true;
}

$('#dosya').addEventListener('change', (e) => {
  ekle(Array.from(e.target.files || []));
  e.target.value = '';
});
$('#deneme').addEventListener('click', () => ekle([denemeDosyasi()]));
$('#yeniden').addEventListener('click', basla);
window.addEventListener('beforeunload', (e) => {
  if (hepsi.some((s) => s.durum === 'sirada' || s.durum === 'yukleniyor')) {
    e.preventDefault();
    e.returnValue = '';
  }
});

basla();
