// Bizim Yol'un tarayıcıdaki telefon uygulaması. Android uygulamasının (telefon/Merkez, EsleSayfa, AnaSayfa, Sohbet, AyarSayfa)
// davranışını ve yazılarını izler: arabadaki kodla bağlanma, yazışma, canlı harita, fotoğraf, video ve sesli mesaj.
import {Kod, Eslesme, Kopru, ORTAK, ayarWeb, BellekDepo, NIDA, SAIM, YAZI, SES, FOTO, VIDEO, OLAY} from './kopru.js';
import {Depo} from './depo.js';
import {kutuphane, Harita} from './harita.js';
import {fotoHazirla, videoBilgi, Kaydedici, turu, SES_EN_UZUN, SES_EN_KISA, VIDEO_EN_COK, VIDEO_EN_UZUN} from './medya.js';

const SURUM = '0.2.1';
const el = id => document.getElementById(id);

// ---------------------------------------------------------------------------------------------- çizimler (Simge.java, Logo.java)

const S = {
  ARABA: 'M4.6 12.4L6.3 7.4A1.8 1.8 0 0 1 8 6.2H16A1.8 1.8 0 0 1 17.7 7.4L19.4 12.4M4.6 12.4H19.4A1.4 1.4 0 0 1 20.8 13.8V18.2H3.2V13.8A1.4 1.4 0 0 1 4.6 12.4ZM5.4 18.2V20M18.6 18.2V20M7 15.3H7.01M17 15.3H17.01',
  KILIT: 'M6.6 10.8H17.4A1.2 1.2 0 0 1 18.6 12V19A1.2 1.2 0 0 1 17.4 20.2H6.6A1.2 1.2 0 0 1 5.4 19V12A1.2 1.2 0 0 1 6.6 10.8ZM8.4 10.8V7.6A3.6 3.6 0 0 1 15.6 7.6V10.8',
  CARPI: 'M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5',
  TIK: 'M5 12.6L9.6 17.2L19 7.4',
  HOPARLOR: 'M4 9.5V14.5H7.2L12 18.5V5.5L7.2 9.5ZM15.5 9.2A4 4 0 0 1 15.5 14.8M18 6.8A7.4 7.4 0 0 1 18 17.2',
  AYAR: 'M4 7.5H12.5M17.5 7.5H20M4 16.5H6.5M11.5 16.5H20M15 10A2.5 2.5 0 1 0 15 5A2.5 2.5 0 0 0 15 10ZM9 19A2.5 2.5 0 1 0 9 14A2.5 2.5 0 0 0 9 19Z',
  SAAT: 'M12 20.6A8.6 8.6 0 1 0 12 3.4A8.6 8.6 0 0 0 12 20.6ZM12 7.4V12L15.2 14',
  GONDER: 'M12 19V5.5M6.2 11.2L12 5.4L17.8 11.2',
  BUYUT: 'M14 4.5H19.5V10M19.5 4.5L13.4 10.6M10 19.5H4.5V14M4.5 19.5L10.6 13.4',
  OYNAT: 'M8.2 5.2V18.8L19.4 12Z',
  DURAKLAT: 'M8.5 5.5V18.5M15.5 5.5V18.5',
  GERI: 'M14.5 5.5L8 12L14.5 18.5',
  KONUM: 'M12 21C12 21 18.8 14.9 18.8 9.8A6.8 6.8 0 1 0 5.2 9.8C5.2 14.9 12 21 12 21ZM12 12.3A2.5 2.5 0 1 0 12 7.3A2.5 2.5 0 0 0 12 12.3Z',
  MIK: 'M12 15A3.2 3.2 0 0 0 15.2 11.8V6.2A3.2 3.2 0 0 0 8.8 6.2V11.8A3.2 3.2 0 0 0 12 15ZM5.8 11.6A6.2 6.2 0 0 0 18.2 11.6M12 17.8V21',
  KAMERA: 'M4 8H7L8.6 5.6H15.4L17 8H20A1.4 1.4 0 0 1 21.4 9.4V17.6A1.4 1.4 0 0 1 20 19H4A1.4 1.4 0 0 1 2.6 17.6V9.4A1.4 1.4 0 0 1 4 8ZM12 16.6A3.5 3.5 0 1 0 12 9.6A3.5 3.5 0 0 0 12 16.6Z',
  VIDEO: 'M4 6.8H13.8A1.6 1.6 0 0 1 15.4 8.4V15.6A1.6 1.6 0 0 1 13.8 17.2H4A1.6 1.6 0 0 1 2.4 15.6V8.4A1.6 1.6 0 0 1 4 6.8ZM15.4 10.7L21.4 7.4V16.6L15.4 13.3',
  GALERI: 'M4.6 4.6H19.4A1.6 1.6 0 0 1 21 6.2V17.8A1.6 1.6 0 0 1 19.4 19.4H4.6A1.6 1.6 0 0 1 3 17.8V6.2A1.6 1.6 0 0 1 4.6 4.6ZM3.4 16.6L8.2 11.8L11.8 15.4L14.8 12.4L20.6 17.8M15.6 9.9A1.3 1.3 0 1 0 15.6 7.3A1.3 1.3 0 0 0 15.6 9.9Z',
  YON: 'M20.4 3.6L3.6 10.7L10.6 13.4L13.3 20.4Z',
  MESAJ: 'M5.6 5H18.4A2 2 0 0 1 20.4 7V14.6A2 2 0 0 1 18.4 16.6H11L6.8 20V16.6H5.6A2 2 0 0 1 3.6 14.6V7A2 2 0 0 1 5.6 5Z',
  UYARI: 'M12 4.2L21 19.6H3ZM12 10V14.2M12 16.9H12.01',
};

function simge(d, kalinlik = 2, dolu = false) {
  return `<svg viewBox="0 0 24 24" fill="${dolu ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${kalinlik}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}

/** Yazı değiştiyse yazar: ekran okuyucu aynı satırı yeniden okumasın. */
function yaz(e, s) {
  if (e.textContent !== s) e.textContent = s;
}

/** Bizim Yol'un simgesi: iki halka, aralarında bir yol. Her kopyanın renk geçişi kendi adını taşır. */
function logo(ad) {
  return '<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="' + ad + '" gradientUnits="userSpaceOnUse" x1="13" y1="34" x2="35" y2="14"><stop offset=".12" stop-color="#FFB765"/><stop offset=".88" stop-color="#6E9DFF"/></linearGradient></defs>'
    + '<rect width="48" height="48" rx="13" fill="#14202B"/><path d="M13.5 33.5C13.5 19.5 34.5 28.5 34.5 14.5" fill="none" stroke="url(#' + ad + ')" stroke-width="5.6" stroke-linecap="round"/>'
    + '<circle cx="13.5" cy="34.5" r="7.3" fill="#FFB765"/><circle cx="34.5" cy="13.5" r="7.3" fill="#6E9DFF"/><circle cx="13.5" cy="34.5" r="2.7" fill="#14202B"/><circle cx="34.5" cy="13.5" r="2.7" fill="#14202B"/></svg>';
}

// ---------------------------------------------------------------------------------------------- Türkçe ekler (Ek.java) ve saatler (D.java)

const UNLU = 'aıoueiöüAIOUEİÖÜâîûÂÎÛ', KALIN = 'aıouAIOUâÂ', SERT = 'fstkçşhpFSTKÇŞHP';
function sonUnlu(s) {
  for (let i = s.length - 1; i >= 0; i--) if (UNLU.includes(s[i])) return s[i];
  return 'e';
}
const kalin = s => KALIN.includes(sonUnlu(s));
const Ek = {
  /** Nida’ya, Saim’e */
  e: s => s + '’' + (s !== '' && UNLU.includes(s[s.length - 1]) ? 'y' : '') + (kalin(s) ? 'a' : 'e'),
  /** Nida’dan, Mehmet’ten */
  den: s => s + '’' + (s !== '' && SERT.includes(s[s.length - 1]) ? 't' : 'd') + (kalin(s) ? 'an' : 'en'),
  /** 18:22’den, 18:30’dan, 09:00’dan: ek, sayının okunuşuna göre değişir. */
  saatten(saat, dakika) {
    const n = dakika > 0 ? dakika : saat;
    const b = ['', 'den', 'den', 'ten', 'ten', 'ten', 'dan', 'den', 'den', 'dan'], o = ['dan', 'dan', 'den', 'dan', 'tan', 'den'];
    return iki(saat) + ':' + iki(dakika) + '’' + (n % 10 > 0 ? b[n % 10] : o[Math.floor(n / 10)]);
  },
};
const iki = n => (n < 10 ? '0' : '') + n;
function saat(z) {
  const d = new Date(z);
  return iki(d.getHours()) + ':' + iki(d.getMinutes());
}
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const gunNo = d => d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate();
/** "18:22’den beri"; dünden kalmaysa "dün 18:22’den beri", daha eskiyse tarih. */
function beri(z) {
  const a = new Date(z), b = new Date(), s = Ek.saatten(a.getHours(), a.getMinutes()) + ' beri';
  if (gunNo(a) === gunNo(b)) return s;
  b.setDate(b.getDate() - 1);
  if (gunNo(a) === gunNo(b)) return 'dün ' + s;
  return Ek.den(a.getDate() + ' ' + AYLAR[a.getMonth()]) + ' beri';
}
function gunAdi(z) {
  const a = new Date(z), b = new Date();
  if (gunNo(a) === gunNo(b)) return 'Bugün';
  b.setDate(b.getDate() - 1);
  if (gunNo(a) === gunNo(b)) return 'Dün';
  return a.getDate() + ' ' + AYLAR[a.getMonth()] + (a.getFullYear() === new Date().getFullYear() ? '' : ' ' + a.getFullYear());
}
function sure(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return Math.floor(s / 60) + ':' + iki(s % 60);
}

// ---------------------------------------------------------------------------------------------- durum

let depo, kalici = true;
let kopru = null, kuruluyor = null;
let eslesme = null, aday = null, adayAd = '', esleSaat = null;
/** Eşleşirken aktarma noktalarına ulaşıldı mı; bu denemede hiç ulaşıldı mı. */
let esleBagli = false, esleUlasti = false;
/** YOK, ARANIYOR, BAGLANIYOR, OLDU, OLMADI */
let es = 'YOK';
let baslangic = 0, bagliAni = 0, gizlendi = 0, arkaSaat = null;
const gunluk = [];
/** Harita: YOK (daha denenmedi), YUKLENIYOR, VAR, OLMADI. */
let harita = null, haritaDurum = 'YOK', haritaSon = 0, haritaDeneme = 0;
/** Harita bu telefonda daha önce açıldıysa yüklenirken de yeri ayrılır: ekran açılışta zıplamasın. */
let haritaBeklenen = false;
/** Büyük harita açık mı; harita arabayı izliyor mu; yazışma (0) ile büyük harita (1) arasındaki geçişin o anki yeri. */
let buyuk = false, takip = true, oran = 0, oranCan = 0;
let enYuksek = 0, sonEn = 0;
/** Göndermeye hazırlanan fotoğraf ve videolar: yazışmanın sonunda hemen görünür, hazır olunca yola çıkar. */
const hazirlananlar = [];
let hazirlikSuruyor = false, hazirlikNo = 0;
/** Süren ses kaydı. */
let kayit = null;
/** Çalan sesli mesaj. */
const calar = {ses: null, id: '', caliyor: false, oran: 0, kalan: 0, adres: null, sure: 0};
/** Balonlardaki görüntülerin adresleri: mesaj kimliği -> {kapak, tam, oran, isteniyor}. */
const adresler = new Map();
/** Göndermeden önce bakılan görüntüler. */
let onizleme = null;
let buyukAdres = null, bildiriSaat = null;

let sonGunluk = '', sonGunlukSayi = 0;
/** Art arda yinelenen satır tek satırda sayılır: günlük kısa ve okunur kalsın. */
function gunlukYaz(s) {
  if (s === sonGunluk && gunluk.length > 0) {
    gunluk[gunluk.length - 1] = saat(Date.now()) + ' ' + s + ' ×' + ++sonGunlukSayi;
    return;
  }
  sonGunluk = s;
  sonGunlukSayi = 1;
  gunluk.push(saat(Date.now()) + ' ' + s);
  if (gunluk.length > 300) gunluk.splice(0, 100);
}

/** Yalnız bu bilgisayarda yapılan denemelerde başka aktarıcı verilebilir; yayındaki sayfada hep ortak noktalar kullanılır. */
const yerel = () => location.hostname === 'localhost' || location.hostname === '127.0.0.1';
function sunucular() {
  const a = yerel() ? new URLSearchParams(location.search).get('aktarici') : null;
  return a ? a.split(',') : ORTAK;
}

/** Yalnız bu bilgisayardaki denemelerde harita kütüphanesinin yerine başka dosya verilebilir; yayındaki sayfada hep asıl kütüphane yüklenir. */
function haritaKaynak() {
  const a = yerel() ? new URLSearchParams(location.search).get('harita') : null;
  return a && /^[a-z0-9.-]+\.js$/.test(a) ? a : null;
}

const nida = () => depo.ayar('nida', 'Nida');
const saim = () => depo.ayar('saim', 'Saim');
const anahtar = () => Kod.metinden(depo.ayar('anahtar', null));
/** Yazışma ekranda mı: ekrandaysa gelen yazı okunmuş sayılır. */
const onde = () => document.visibilityState === 'visible' && !el('ana').hidden;
const canli = () => kopru != null && kopru.karsiVar() && !kopru.karsiUyku();
const haritaVar = () => harita != null || haritaBeklenen;

// ---------------------------------------------------------------------------------------------- köprü

const iz = {
  mesajlar() {
    goruldu();
    ciz();
  },
  geldi() {
    goruldu();
    ciz();
  },
  konum(k) {
    haritaYap(h => h.konum(k));
    ciz();
  },
  hal() {
    const k = kopru;
    if (k == null) return;
    if (aday != null && k.karsiVar()) {
      // Araba yeni yerde göründü: bağlantı kalıcı olur
      depo.ayarYaz('anahtar', Kod.metin(aday));
      aday = null;
      es = 'OLDU';
      clearTimeout(esleSaat);
      if (eslesme != null) eslesme.durdur();
      eslesme = null;
      if (!depo.ayar('saimElle', false) && adayAd !== '') depo.ayarYaz('saim', adayAd);
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      gunlukYaz('araba bağlandı');
    }
    if (k.bagli() && bagliAni === 0) {
      // Aktarıcıya yeni ulaşıldı: arabanın orada olup olmadığı bir iki saniyede belli olur
      bagliAni = Date.now();
      setTimeout(ciz, 1700);
    }
    if (!k.bagli()) bagliAni = 0;
    if (k.karsiVar()) {
      depo.ayarYaz('durum', k.karsiYolda() ? 'YOLDA' : 'ACIK');
      depo.ayarYaz('karsiSon', Date.now());
    } else if (k.karsiSon() > depo.ayar('karsiSon', 0)) {
      depo.ayarYaz('karsiSon', k.karsiSon());
    }
    const ad = k.karsiAdi();
    if (ad !== '' && !depo.ayar('saimElle', false) && ad !== saim()) depo.ayarYaz('saim', ad);
    ciz();
  },
  dosya() {
    ciz();
  },
  veriGeldi() {
  },
  rapor() {
  },
};

function kopruKur(a) {
  // Kurulumlar sıraya girer: öne gelme, ağın dönmesi ve bağlanma aynı ana denk gelebilir
  kuruluyor = (kuruluyor || Promise.resolve()).then(async () => {
    const eski = kopru;
    kopru = null;
    if (eski != null) await eski.durdur();
    try {
      const k = await Kopru.kur(false, a, depo, sunucular(), ayarWeb(), iz, gunlukYaz);
      k.adim(nida());
      kopru = k;
      baslangic = Date.now();
      bagliAni = 0;
      k.baslat();
      if (k.sonKonum != null) haritaYap(h => h.konum(k.sonKonum));
      izleBak();
      hazirla();
    } catch (e) {
      gunlukYaz('HATA köprü kurulamadı: ' + e);
    }
    ciz();
  });
  return kuruluyor;
}

/** Haritaya söylenen her şey buradan geçer: haritadaki beklenmeyen bir hata yazışmayı durdurmasın, günlüğe yazılsın. */
function haritaYap(is) {
  if (harita == null) return;
  try {
    is(harita);
  } catch (e) {
    gunlukYaz('harita: ' + String(e && e.message || e).substring(0, 160));
  }
}

/** Harita ekrandayken araba yerini sık yollar; ekranda değilken boşuna yollamaz. */
function izleBak() {
  if (kopru != null) kopru.izle(harita != null && onde());
}

/** Ekrandaki yazılar okunmuş sayılır. Sesli mesaj dinlenince, fotoğraf açılınca sayılır. */
function goruldu() {
  if (!onde() || kopru == null) return;
  for (const m of kopru.gorunen) if (m.kim === SAIM && m.okundu === 0 && m.tur === YAZI) kopru.okundu(m.id, false);
}

// ---------------------------------------------------------------------------------------------- arabayı bağlama

function esle(kod) {
  esleBitir();
  es = 'ARANIYOR';
  eslesme = new Eslesme(false, kod, nida(), sunucular(), {
    anahtar(a, ad) {
      if (eslesme == null) return;
      aday = a;
      adayAd = ad;
      es = 'BAGLANIYOR';
      kopruKur(a);
    },
    bagli(b) {
      esleBagli = b;
      esleUlasti = esleUlasti || b;
      ciz();
    },
  }, gunlukYaz);
  esleBagli = esleUlasti = false;
  eslesme.baslat();
  esleSaat = setTimeout(() => {
    if (es !== 'ARANIYOR' && es !== 'BAGLANIYOR') return;
    esleBitir();
    es = 'OLMADI';
    ciz();
  }, 30000);
  ciz();
}

/** Vazgeçildi ya da olmadı: önceki araba varsa ona dönülür. */
function esleBitir() {
  clearTimeout(esleSaat);
  if (eslesme != null) eslesme.durdur();
  eslesme = null;
  if (aday != null) {
    aday = null;
    const a = anahtar();
    if (a != null) kopruKur(a);
    else if (kopru != null) {
      const k = kopru;
      kopru = null;
      k.durdur();
    }
  }
  es = 'YOK';
}

// ---------------------------------------------------------------------------------------------- çizim

let cizilecek = false, esleAcik = false;
function ciz() {
  if (cizilecek) return;
  cizilecek = true;
  requestAnimationFrame(() => {
    cizilecek = false;
    try {
      cizHepsi();
    } catch (e) {
      gunlukYaz('HATA çizim ' + e);
    }
  });
}

function cizHepsi() {
  const bagliAraba = anahtar() != null;
  const esleGoster = !bagliAraba || esleAcik || es === 'ARANIYOR' || es === 'BAGLANIYOR' || es === 'OLMADI';
  if (es === 'OLDU') {
    // Bağlandı: yazışmaya geçilir
    es = 'YOK';
    esleAcik = false;
    el('kod').value = '';
    cizHepsi();
    setTimeout(() => el('yazi').focus({preventScroll: true}), 50);
    return;
  }
  const anaAcildi = !esleGoster && el('ana').hidden;
  el('esle').hidden = !esleGoster;
  el('ana').hidden = esleGoster;
  if (esleGoster) cizEsle(bagliAraba);
  else {
    haritaBak();
    if (anaAcildi) {
      yerlestir();
      haritaYap(h => h.boyut());
    }
    cizBaslik();
    cizSohbet();
  }
  izleBak();
  if (!el('ayar').hidden) cizAyar();
}

function cizEsle(bagliAraba) {
  const ara = es === 'ARANIYOR' || es === 'BAGLANIYOR', olmadi = es === 'OLMADI';
  el('esleGiris').hidden = ara || olmadi;
  el('esleBekle').hidden = !ara;
  el('esleOlmadi').hidden = !olmadi;
  el('esleVazgec').hidden = !bagliAraba;
  el('kayitUyari').hidden = kalici;
  if (ara) {
    el('esleBaslik').textContent = 'Bizim Yol';
    el('esleYazi').textContent = 'Kod doğru. Araba ile telefon tanışıyor, birkaç saniye sürer.';
    // Nerede beklendiği görünsün: telefonun interneti mi, arabanın yanıtı mı
    el('esleDurum').textContent = es === 'BAGLANIYOR' ? 'Araba bulundu, bağlantı kuruluyor' : esleBagli ? 'Kod gönderildi, arabanın yanıtı bekleniyor' : 'İnternete bağlanılıyor';
  } else if (olmadi) {
    el('esleBaslik').textContent = 'Arabaya ulaşamadım';
    el('esleYazi').textContent = 'Araç ekranında kod sayfası açık kalsın, ikisinde de internet olsun. Sonra yeniden dene.';
    el('esleNeden').textContent = esleUlasti ? 'Bu telefon internete çıktı ama araba yanıt vermedi.' : 'Bu telefon aktarma noktalarına bağlanamadı: internet yok ya da kısıtlı olabilir.';
    // Sorun bildirirken ekran görüntüsü yetsin: bağlantı günlüğünün sonu (kod ve mesaj yazısı günlükte yoktur)
    el('esleGunluk').textContent = 'Bizim Yol web ' + SURUM + '\n' + gunluk.slice(-14).join('\n');
  } else {
    const ad = nida(), ek = Ek.e(ad);
    el('esleBaslik').textContent = 'Arabayı bağla';
    el('esleYazi').textContent = 'Arabada Asistan’ı açın; önce dişliye, sonra soldaki “' + ad + '”' + ek.substring(ek.indexOf('’') + 1) + ', ardından “Telefon bağla”ya dokunun. Çıkan kodu buraya yazın.';
  }
}

/** Arabadan son haber: bağlantı koptu mu, park mı anlamak için. */
const sonHaber = () => Math.max(kopru == null ? 0 : kopru.karsiSon(), depo.ayar('karsiSon', 0));
/** Araba yoldayken haber kesildi ve "kapandım" demedi: bağlantı kopmuştur. */
const koptu = () => kopru != null && depo.ayar('durum', '') === 'YOLDA' && !kopru.karsiAyrildi() && sonHaber() > 0 && Date.now() - sonHaber() < 5 * 60000;

/** Ekranın başlığı ve altındaki satır (Merkez.baslik). Harita varsa alt satırda arabanın bulunduğu cadde yazar. */
function baslik() {
  const k = kopru, s = saim();
  if (k == null) return ['Bizim Yol', '', false];
  const son = k.sonKonum, h = haritaVar(), yer = h ? depo.ayar('cadde', '') : '';
  if (!navigator.onLine) return ['Telefonda internet yok', 'Gelince kendiliğinden bağlanır', false];
  // Tarayıcı her açılışta baştan bağlanır: bağlanana ve arabanın hâli belli olana dek eski hâl gösterilmez
  if (!k.bagli()) return ['Bağlanıyor', h && son != null ? 'Son görülen yer: ' + (yer === '' ? saat(son.zaman) : yer) : '', false];
  if (canli()) {
    if (!k.karsiKonumAcik()) return ['Konum kapalı', s + ' konum paylaşımını kapattı', true];
    return [s + (k.karsiYolda() ? ' yolda' : ' durdu'), !h ? 'Araba açık, yazdığın hemen okunur' : son == null ? 'Arabanın yeri bekleniyor' : yer === '' ? 'Şimdi' : yer + ', şimdi', true];
  }
  if (!k.karsiVar() && Date.now() - bagliAni < 1500) return ['Bağlanıyor', '', false];
  const z = sonHaber();
  if (koptu()) return ['Bağlantı koptu', h ? 'Son görülen yer: ' + (yer !== '' ? yer : son == null ? 'bilinmiyor' : saat(son.zaman)) : 'Son haber ' + saat(z), false];
  const b = z > 0 ? beri(z) : '';
  return ['Araba park halinde', b === '' ? 'Yazdıkların araba çalışınca okunur' : yer !== '' ? yer + ', ' + b : b, false];
}

/** Büyük haritadaki açıklama satırı (Merkez.tazelik). */
function tazelik() {
  const k = kopru;
  if (k == null) return '';
  if (canli()) {
    if (!k.karsiKonumAcik()) return saim() + ' konum paylaşımını kapattı';
    return k.karsiYolda() ? 'Canlı, harita kendiliğinden yenilenir' : 'Canlı, araba şu an duruyor';
  }
  if (koptu()) return 'Bağlantı gelince yeniden canlı olur';
  const z = sonHaber();
  if (z <= 0) return 'Arabanın yeri araba çalışınca gelir';
  const b = beri(z);
  return b.charAt(0).toLocaleUpperCase('tr') + b.substring(1) + ' burada';
}

function cizBaslik() {
  const [b, a, acik] = baslik();
  yaz(el('baslik'), b);
  yaz(el('altBaslik'), a);
  el('kartSimge').classList.toggle('kapali', !acik);
  if (harita == null) return;
  const k = kopru, konumAcik = k == null || k.karsiKonumAcik(), c = canli();
  haritaYap(h => h.hal(c, konumAcik));
  yaz(el('pBaslik'), b);
  const cadde = depo.ayar('cadde', ''), semt = depo.ayar('semt', '');
  const y = cadde === '' ? semt : semt === '' ? cadde : cadde + ', ' + semt;
  yaz(el('pYer'), y);
  el('pYer').hidden = y === '';
  yaz(el('pTaze'), tazelik());
  el('pNokta').className = 'nokta' + (c && konumAcik ? ' canli' : konumAcik ? ' mavi' : '');
  el('tarif').disabled = k == null || k.sonKonum == null;
}

/** Nida'nın yazdığının arabadaki hâli: [simge, yazı] (Sohbet.durumu). */
function durumu(x) {
  const ses = x.tur === SES, c = canli(), b = kopru != null && kopru.bagli();
  if (x.okundu > 0) return [x.sessiz ? S.TIK : S.HOPARLOR, (x.sessiz ? 'Araç ekranında gösterildi ' : ses ? 'Arabada dinlendi ' : 'Arabada okundu ') + saat(x.okundu)];
  if (x.okunuyor) return [S.HOPARLOR, ses ? 'Arabada çalıyor' : 'Arabada okunuyor'];
  if (x.ulasti > 0 && c && (x.dosya == null || x.dosya.yuzde >= 100)) return [S.TIK, 'Arabaya ulaştı'];
  if (!b) return [S.SAAT, 'İnternet gelince gidecek'];
  return [S.SAAT, c ? 'Gidiyor' : ses ? 'Araba çalışınca dinlenecek' : 'Araba çalışınca okunacak'];
}

/** Fotoğrafın ya da videonun arabadaki hâli (Sohbet.gorselDurumu). */
function gorselDurumu(x) {
  const c = canli(), b = kopru != null && kopru.bagli();
  if (x.acildi > 0) return [S.TIK, 'Arabada açıldı ' + saat(x.acildi)];
  if (x.dosya != null && x.dosya.yuzde >= 100) return [S.TIK, x.tur === VIDEO && c && kopru.karsiYolda() ? 'Ulaştı, durunca açılacak' : 'Arabaya ulaştı'];
  if (!b) return [S.SAAT, 'İnternet gelince gidecek'];
  return [S.SAAT, c ? 'Gidiyor' : 'Araba çalışınca gidecek'];
}

// ---------------------------------------------------------------------------------------------- yazışma

const satirlar = new Map();
let sonSayi = 0;
const CUBUK = 26;

function oge(ad, sinif, yazi) {
  const e = document.createElement(ad);
  if (sinif) e.className = sinif;
  if (yazi != null) e.textContent = yazi;
  return e;
}

/** Balonun altındaki durum satırı. nokta: daha dinlenmemiş sesli mesaj. */
function altSatir(d, nokta) {
  const alt = oge('div', 'alt');
  if (d[0]) alt.innerHTML = simge(d[0], 2.2);
  alt.append(d[1]);
  if (nokta) alt.append(oge('span', 'yeni'));
  return alt;
}

/** Sesli mesajın çubukları: rakamlar 0-9, boşsa düz çizgi (Dalga.rakamlar). */
function cubuklar(e, rakamlar, adet, enAz, boy) {
  e.textContent = '';
  for (let i = 0; i < adet; i++) {
    const c = rakamlar === '' ? 3 : Math.max(0, Math.min(9, rakamlar.charCodeAt(Math.floor(i * rakamlar.length / adet)) - 48)), b = oge('i');
    b.style.height = Math.round(enAz + (boy - enAz) * c / 9) + 'px';
    e.append(b);
  }
}

function sesSatiri(s, x, benim, d) {
  const balon = oge('div', 'balon ses'), sec = calar.id === x.id, cal = sec && calar.caliyor, var_ = x.dosya != null && x.dosya.burada;
  const dugme = oge('button', 'oynat');
  dugme.type = 'button';
  dugme.innerHTML = !var_ ? simge(S.SAAT, 2.2) : cal ? simge(S.DURAKLAT, 2.6) : simge(S.OYNAT, 2.6, true);
  dugme.setAttribute('aria-label', !var_ ? 'Sesli mesaj iniyor' : cal ? 'Duraklat' : 'Sesli mesajı dinle');
  dugme.disabled = !var_;
  dugme.addEventListener('click', () => sesBas(x.id));
  const dalga = oge('span', 'dalga'), sr = oge('span', 'ses-sure');
  dalga.setAttribute('aria-hidden', 'true');
  cubuklar(dalga, x.dosya == null ? '' : x.dosya.dalga, CUBUK, 4, 32);
  balon.append(dugme, dalga, sr);
  s.dalga = dalga;
  s.sure = sr;
  s.ms = x.dosya == null ? 0 : x.dosya.sure;
  s.e.append(balon, altSatir(d, !benim && x.okundu === 0));
  sesIlerle(s, sec);
}

/** Çalan sesin dinlenmiş kısmı koyu, kalanı soluk; yanında kalan süre. */
function sesIlerle(s, sec) {
  if (!s || !s.dalga) return;
  const l = s.dalga.children, n = sec ? calar.oran * l.length : -1;
  for (let i = 0; i < l.length; i++) l[i].classList.toggle('sonra', n >= 0 && i >= n);
  yaz(s.sure, sure(sec ? calar.kalan : s.ms));
}

/** Görüntünün balondaki boyu: dik ve yatay kendi oranında durur, çok uzunları kırpılır. */
const kirp = o => Math.max(0.62, Math.min(1.28, o));

function adresi(id) {
  let a = adresler.get(id);
  if (!a) adresler.set(id, a = {kapak: null, tam: null, oran: 0, isteniyor: false});
  return a;
}

function adresBirak(id) {
  const a = adresler.get(id);
  if (!a) return;
  for (const u of [a.kapak, a.tam]) if (u) URL.revokeObjectURL(u);
  adresler.delete(id);
}

/** Fotoğraf ya da video balonu: üstte görüntü, altında notu; giderken üstünde ne kadarının gittiği. */
function gorselKur(s, benim, resimAdres, oranBilinen, perdeYazi, yuzde, video, videoSure, not, d, etiket, bas) {
  const balon = oge('div', 'resim-balon'), yuva = oge('button', 'gorsel');
  yuva.type = 'button';
  yuva.setAttribute('aria-label', etiket);
  yuva.style.aspectRatio = '1 / ' + (oranBilinen > 0 ? kirp(oranBilinen) : 0.75);
  if (resimAdres) {
    const r = oge('img');
    r.alt = '';
    r.decoding = 'async';
    r.draggable = false;
    r.src = resimAdres;
    yuva.append(r);
    s.resim = r;
  }
  if (perdeYazi != null) {
    const g = oge('span', 'gidis');
    g.append(oge('span', null, perdeYazi));
    if (yuzde >= 0) {
      const serit = oge('span', 'serit'), dolu = oge('i');
      dolu.style.width = Math.max(0, Math.min(100, yuzde)) + '%';
      serit.append(dolu);
      g.append(serit);
    }
    yuva.append(oge('span', 'perde'), g);
  } else if (video) {
    const o = oge('span', 'oynat-daire');
    o.innerHTML = simge(S.OYNAT, 2, true);
    yuva.append(o, oge('span', 'video-sure', sure(videoSure)));
  }
  yuva.addEventListener('click', bas);
  balon.append(yuva);
  if (not !== '') balon.append(oge('div', 'resim-not', not));
  s.yuva = yuva;
  s.e.append(balon, altSatir(d, false));
}

function gorselSatiri(s, x, benim, sonNida) {
  const a = adresi(x.id), v = x.tur === VIDEO, var_ = x.dosya != null && x.dosya.burada;
  if (a.kapak == null && x.kapak != null) a.kapak = URL.createObjectURL(new Blob([x.kapak], {type: 'image/jpeg'}));
  const y = x.dosya == null ? 100 : x.dosya.yuzde, c = canli(), b = kopru != null && kopru.bagli();
  let perde = null, d;
  if (benim) {
    const yolda = y < 100 && c && b && x.acildi === 0;
    if (yolda) perde = 'Arabaya gidiyor';
    const h = gorselDurumu(x);
    d = x.acildi > 0 && x.id !== sonNida ? [null, saat(x.zaman)] : [h[0], yolda && y > 0 ? 'Gidiyor, yüzde ' + y : h[1]];
  } else {
    if (!var_) perde = 'İniyor';
    d = [null, saat(x.zaman)];
  }
  gorselKur(s, benim, a.tam || a.kapak, a.oran, perde, perde == null ? -1 : y, v, x.dosya == null ? 0 : x.dosya.sure, x.yazi, d, v ? 'Videoyu aç' : 'Fotoğrafı aç', () => {
    if (var_) buyukAc(x.id);
  });
  if (s.resim && a.oran === 0) {
    s.resim.addEventListener('load', () => {
      if (a.oran !== 0 || s.resim.naturalWidth === 0) return;
      a.oran = s.resim.naturalHeight / s.resim.naturalWidth;
      boyuDegisti(() => {
        s.yuva.style.aspectRatio = '1 / ' + kirp(a.oran);
      });
    });
  }
  // Fotoğrafın kendisi bu telefondaysa küçük hâlin yerine o gösterilir: daha net
  if (!v && var_ && a.tam == null && !a.isteniyor && kopru != null) {
    a.isteniyor = true;
    kopru.dosyaOku(x.dosya).then(veri => {
      if (veri == null || !adresler.has(x.id) || adresler.get(x.id) !== a) return;
      a.tam = URL.createObjectURL(new Blob([veri], {type: turu(x.dosya.uzanti, false)}));
      const sat = satirlar.get(x.id);
      if (sat && sat.resim) sat.resim.src = a.tam;
      else if (sat) sat.imza = '';
      ciz();
    }).catch(() => {});
  }
}

/** Satırın boyu değişirken yazışma en alttaysa en altta kalır. */
function boyuDegisti(is) {
  const kutu = el('sohbet'), dipte = kutu.scrollHeight - kutu.scrollTop - kutu.clientHeight < 90;
  is();
  if (dipte) kutu.scrollTop = kutu.scrollHeight;
}

function hazirlikSatiri(s, h) {
  gorselKur(s, true, h.adres, h.oran, h.hata != null ? h.hata : 'Hazırlanıyor', -1, false, 0, h.not, h.hata != null ? [S.UYARI, 'Dokununca kaldırılır'] : [S.SAAT, 'Hazırlanıyor'],
    h.hata != null ? 'Gönderilemedi, kaldır' : h.video ? 'Video hazırlanıyor' : 'Fotoğraf hazırlanıyor', () => {
      if (h.hata != null) hazirlikSil(h);
    });
  if (s.resim && !(h.oran > 0)) {
    s.resim.addEventListener('load', () => {
      if (h.oran > 0 || s.resim.naturalWidth === 0) return;
      h.oran = s.resim.naturalHeight / s.resim.naturalWidth;
      boyuDegisti(() => {
        s.yuva.style.aspectRatio = '1 / ' + kirp(h.oran);
      });
    });
  }
}

function cizSohbet() {
  const kutu = el('sohbet'), l = kopru == null ? [] : kopru.gorunen;
  const dipte = kutu.scrollHeight - kutu.scrollTop - kutu.clientHeight < 90;
  const toplam = l.length + hazirlananlar.length;
  let sonNida = '';
  for (let i = l.length - 1; i >= 0 && sonNida === ''; i--) if (l[i].kim === NIDA) sonNida = l[i].id;
  const b = kopru != null && kopru.bagli(), c = canli(), yolda = kopru != null && kopru.karsiYolda();
  const var_ = new Set();
  let onceki = null, oncekiGun = 0;
  if (toplam === 0) {
    if (!kutu.querySelector(':scope > .bos')) {
      kutu.textContent = '';
      for (const id of satirlar.keys()) adresBirak(id);
      satirlar.clear();
      // Çalan ses de temizlendi
      if (calar.id !== '') sesDur();
      const d = oge('div', 'bos');
      d.append(oge('strong', null, 'Henüz yazışma yok'), 'Yazdığın arabada sesli okunur, cevabı buraya gelir.');
      kutu.append(d);
    }
    sonSayi = 0;
    return;
  }
  const bos = kutu.querySelector(':scope > .bos');
  if (bos) bos.remove();
  const gun = z => {
    const gn = gunNo(new Date(z));
    if (gn === oncekiGun) return;
    const ad = 'gun-' + gn;
    let g = satirlar.get(ad);
    if (!g) {
      g = {e: oge('div', 'gun'), imza: ''};
      satirlar.set(ad, g);
    }
    yaz(g.e, gunAdi(z));
    var_.add(ad);
    yerlestirOge(kutu, g.e, onceki);
    onceki = g.e;
    oncekiGun = gn;
  };
  for (const x of l) {
    gun(x.zaman);
    const benim = x.kim === NIDA, gorsel = x.tur === FOTO || x.tur === VIDEO, ses = x.tur === SES;
    const sec = ses && calar.id === x.id;
    const imza = [x.tur, x.yazi, x.ulasti > 0, x.okundu, x.acildi, x.okunuyor, x.sessiz, x.dosya ? x.dosya.yuzde + '/' + x.dosya.burada : '', x.kapak != null, x.id === sonNida, b, c, gorsel && yolda, sec, sec && calar.caliyor].join('|');
    let s = satirlar.get(x.id);
    if (!s) {
      s = {e: oge('div'), imza: ''};
      satirlar.set(x.id, s);
    }
    if (s.imza !== imza) {
      s.imza = imza;
      s.e.textContent = '';
      s.dalga = s.sure = s.resim = s.yuva = null;
      if (x.tur === OLAY) {
        s.e.className = 'olay';
        s.e.textContent = x.yazi + ' ' + saat(x.zaman);
      } else {
        s.e.className = 'satir ' + (benim ? 'ben' : 'o');
        if (gorsel) {
          gorselSatiri(s, x, benim, sonNida);
        } else if (ses) {
          // Okunmuş eski satırlarda yalnızca saat kalır: göz son mesaja gitsin
          sesSatiri(s, x, benim, benim ? x.okundu > 0 && x.id !== sonNida ? [null, saat(x.zaman)] : durumu(x) : [null, saat(x.zaman) + (x.okundu > 0 ? ', dinledin' : '')]);
        } else {
          s.e.append(oge('div', 'balon', x.yazi), altSatir(benim ? x.okundu > 0 && x.id !== sonNida ? [null, saat(x.zaman)] : durumu(x) : [null, saat(x.zaman)], false));
        }
      }
    }
    var_.add(x.id);
    yerlestirOge(kutu, s.e, onceki);
    onceki = s.e;
  }
  for (const h of hazirlananlar) {
    gun(h.zaman);
    const imza = [h.hata, h.adres, h.not].join('|');
    let s = satirlar.get(h.id);
    if (!s) {
      s = {e: oge('div', 'satir ben'), imza: ''};
      satirlar.set(h.id, s);
    }
    if (s.imza !== imza) {
      s.imza = imza;
      s.e.textContent = '';
      s.resim = s.yuva = null;
      hazirlikSatiri(s, h);
    }
    var_.add(h.id);
    yerlestirOge(kutu, s.e, onceki);
    onceki = s.e;
  }
  for (const [id, s] of satirlar) {
    if (var_.has(id)) continue;
    s.e.remove();
    satirlar.delete(id);
    adresBirak(id);
    if (calar.id === id) sesDur();
  }
  const sonBenim = hazirlananlar.length > 0 || l.length > 0 && l[l.length - 1].kim === NIDA;
  if (toplam !== sonSayi && (dipte || toplam > sonSayi && sonBenim) || sonSayi === 0) kutu.scrollTop = kutu.scrollHeight;
  sonSayi = toplam;
}

/** Öğeyi verilen öğeden hemen sonraya koyar; zaten oradaysa dokunmaz. */
function yerlestirOge(kutu, e, onceki) {
  const olmasiGereken = onceki ? onceki.nextSibling : kutu.firstChild;
  if (olmasiGereken !== e) kutu.insertBefore(e, olmasiGereken);
}

function enSona() {
  const kutu = el('sohbet');
  requestAnimationFrame(() => {
    kutu.scrollTop = kutu.scrollHeight;
  });
}

function cizAyar() {
  const hal = kopru == null || !kopru.bagli() ? 'Bağlantı bekleniyor' : canli() ? 'Arabaya bağlı' : 'Araba şu an kapalı';
  el('ayarHal').textContent = hal;
  el('ayarNokta').className = 'nokta' + (hal === 'Arabaya bağlı' ? ' acik' : hal === 'Araba şu an kapalı' ? ' bekler' : '');
  el('nidaNot').textContent = 'Mesajın “' + nida() + ' yazdı” diye okunur.';
}

/** Kısa bir haber: birkaç saniye görünür, kendiliğinden kalkar. */
function bildir(s) {
  const b = el('bildiri');
  b.textContent = s;
  b.hidden = false;
  clearTimeout(bildiriSaat);
  bildiriSaat = setTimeout(() => {
    b.hidden = true;
  }, 3200);
}

// ---------------------------------------------------------------------------------------------- harita

function haritaBak() {
  if (haritaDurum === 'YOK' || haritaDurum === 'OLMADI' && haritaDeneme < 4 && navigator.onLine && Date.now() - haritaSon > 30000) haritaKur();
}

async function haritaKur() {
  haritaDurum = 'YUKLENIYOR';
  haritaSon = Date.now();
  haritaDeneme++;
  const ana = el('ana');
  // Yalnız ilk denemede: kütüphane gelmiyorsa ekran her yeni denemede bir harita yerine geçip dönmesin
  if (haritaDeneme === 1 && depo.ayar('haritaOldu', false) && !ana.hidden) {
    haritaBeklenen = true;
    ana.classList.add('haritali');
    yerlestir();
  }
  try {
    const koyu = matchMedia('(prefers-color-scheme: dark)').matches;
    const [ml, stil] = await Promise.all([kutuphane(haritaKaynak()), fetch(koyu ? 'harita-koyu.json' : 'harita-acik.json').then(y => {
      if (!y.ok) throw new Error('harita çizimi okunamadı (' + y.status + ')');
      return y.json();
    })]);
    if (ana.hidden) {
      // Bu arada bağlama sayfasına geçildi: harita yazışma açılınca kurulur
      haritaDurum = 'YOK';
      haritaDeneme--;
      haritaBeklenen = false;
      return;
    }
    ana.classList.add('haritali');
    yerlestir();
    harita = new Harita(ml, el('harita'), stil, {
      yer(cadde, semt) {
        depo.ayarYaz('cadde', cadde);
        depo.ayarYaz('semt', semt);
        ciz();
      },
      takip(b) {
        takip = b;
        el('ortala').hidden = b || !buyuk;
      },
      hata(s) {
        gunlukYaz('harita: ' + s);
      },
    });
    haritaDurum = 'VAR';
    haritaDeneme = 0;
    haritaBeklenen = false;
    takip = true;
    if (!depo.ayar('haritaOldu', false)) depo.ayarYaz('haritaOldu', true);
    el('buyut').hidden = false;
    harita.gorunur(!document.hidden);
    harita.hal(canli(), kopru == null || kopru.karsiKonumAcik());
    if (kopru != null && kopru.sonKonum != null) harita.konum(kopru.sonKonum);
    gunlukYaz('harita açıldı');
    yerlestir();
    izleBak();
  } catch (e) {
    ana.classList.remove('haritali');
    if (harita != null) harita.kapat();
    harita = null;
    haritaDurum = 'OLMADI';
    el('harita').textContent = '';
    el('buyut').hidden = true;
    const n = String(e && e.message || e);
    haritaBeklenen = false;
    // Harita, tarayıcının ekran kartıyla çizim (WebGL) desteğini ister: yoksa yeniden denemenin yararı olmaz
    if (/WebGL/i.test(n)) {
      haritaDeneme = 99;
      depo.ayarYaz('haritaOldu', false);
    }
    gunlukYaz('harita açılamadı: ' + (/WebGL/i.test(n) ? 'bu tarayıcı harita çizemiyor (WebGL yok)' : n.substring(0, 160)));
  }
  ciz();
}

/** Görünüm (açık, koyu) değişti: harita yeni renklerle baştan kurulur. */
function haritaYenile() {
  if (harita == null) return;
  if (buyuk) buyut(false, true);
  harita.kapat();
  harita = null;
  haritaDurum = 'YOK';
  el('harita').textContent = '';
  haritaBak();
}

const yukseklik = () => window.visualViewport ? visualViewport.height : innerHeight;
/** Klavye açıkken görünen kısım belirgin biçimde kısalır. */
const klavyeAcik = () => document.activeElement != null && document.activeElement.id === 'yazi' && enYuksek - yukseklik() > 120;

/** Yazışma yaprağının haritanın üstünde nereden başladığı (AnaSayfa.yaprakUstu). */
function yerlestir() {
  const ana = el('ana');
  if (ana.hidden || !ana.classList.contains('haritali')) return;
  const h = ana.clientHeight, ust = el('olcek').offsetHeight;
  // Klavye açıkken yazışmaya yer kalsın: harita daralır, küçük ekranda kapanır
  const u = klavyeAcik() ? h - ust - 108 > 330 ? ust + 108 : ust + 10 : Math.max(ust + 210, Math.round(h * 0.395));
  ana.style.setProperty('--yaprak-ust', u + 'px');
  oranla();
}

/** Yazışma ile büyük harita arasındaki geçişin o anki karesi (AnaSayfa.oranla). */
function oranla() {
  const y = el('yaprak'), p = el('panel'), ust = el('ust'), geri = el('haritaGeri');
  const yh = y.offsetHeight, ph = p.offsetHeight;
  y.style.transform = oran === 0 ? '' : 'translateY(' + Math.round((yh + 20) * oran) + 'px)';
  p.style.transform = 'translateY(' + Math.round((ph + 20) * (1 - oran)) + 'px)';
  p.style.visibility = oran > 0 ? 'visible' : 'hidden';
  y.style.visibility = oran < 1 ? 'visible' : 'hidden';
  const g = 1 - Math.min(1, oran * 2);
  ust.style.opacity = String(g);
  ust.style.visibility = g > 0 ? 'visible' : 'hidden';
  geri.style.opacity = String(Math.max(0, oran * 2 - 1));
  geri.hidden = !(oran > 0.5);
  el('haritaDokun').hidden = oran !== 0;
  el('ana').style.setProperty('--panel-boy', ph + 'px');
  haritaYap(h => h.pay(Math.round(40 + (8 - 40) * oran), Math.round(yh - 4 + (ph - (yh - 4)) * oran)));
}

/** Haritayı büyütür ya da yazışmaya döner. */
function buyut(b, hemen) {
  if (b === buyuk || harita == null) return;
  buyuk = b;
  el('yazi').blur();
  el('yaprak').inert = b;
  el('panel').inert = !b;
  harita.buyuk(b);
  el('ortala').hidden = takip || !b;
  cancelAnimationFrame(oranCan);
  const bas = oran, son = b ? 1 : 0, t0 = performance.now();
  if (hemen || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    oran = son;
    oranla();
    if (b) el('haritaGeri').focus({preventScroll: true});
    return;
  }
  const adim = t => {
    const o = Math.max(0, Math.min(1, (t - t0) / 420)), k = 1 - Math.pow(1 - o, 3);
    oran = bas + (son - bas) * k;
    oranla();
    if (o < 1) oranCan = requestAnimationFrame(adim);
    else if (b) el('haritaGeri').focus({preventScroll: true});
  };
  oranCan = requestAnimationFrame(adim);
}

/** Arabanın son yerine yol tarifi: telefonun harita uygulaması açılır. */
function tarifAc() {
  const k = kopru == null ? null : kopru.sonKonum;
  if (k == null) return;
  const y = k.enlem.toFixed(6) + ',' + k.boylam.toFixed(6);
  const elma = /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  window.open(elma ? 'https://maps.apple.com/?daddr=' + y + '&dirflg=d' : 'https://www.google.com/maps/dir/?api=1&destination=' + y, '_blank', 'noopener,noreferrer');
}

// ---------------------------------------------------------------------------------------------- sesli mesaj: dinleme

let sessizAdres = null;
/** Çok kısa, sessiz bir ses: iPhone, dokunuş anında bir kez çalınan çaların sonraki sesleri çalmasına izin verir. */
function sessiz() {
  if (sessizAdres != null) return sessizAdres;
  const n = 800, v = new DataView(new ArrayBuffer(44 + n));
  const yaz4 = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  yaz4(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  yaz4(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  yaz4(36, 'data');
  v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  sessizAdres = URL.createObjectURL(new Blob([v.buffer], {type: 'audio/wav'}));
  return sessizAdres;
}

function calarAl() {
  if (calar.ses != null) return calar.ses;
  const a = new Audio();
  a.preload = 'auto';
  calar.ses = a;
  const asil = () => calar.adres != null && a.src === calar.adres;
  const haber = () => {
    if (!asil()) return;
    const t = Number.isFinite(a.duration) && a.duration > 0 ? a.duration * 1000 : Math.max(1, calar.sure), z = a.currentTime * 1000;
    calar.oran = Math.min(1, z / t);
    calar.kalan = Math.max(0, t - z);
    sesIlerle(satirlar.get(calar.id), true);
  };
  a.addEventListener('timeupdate', haber);
  a.addEventListener('playing', () => {
    if (!asil()) return;
    calar.caliyor = true;
    ciz();
  });
  a.addEventListener('pause', () => {
    if (!asil()) return;
    calar.caliyor = false;
    ciz();
  });
  a.addEventListener('ended', () => {
    if (!asil()) return;
    const id = calar.id, m = kopru == null ? null : kopru.bul(id);
    sesDur();
    // Saim'in sesi sonuna dek dinlendi: araba bilir
    if (m != null && m.kim === SAIM) kopru.okundu(id, false);
  });
  a.addEventListener('error', () => {
    if (!asil()) return;
    gunlukYaz('ses çalınamadı: ' + (a.error ? a.error.code : '?'));
    sesDur();
    bildir('Bu ses çalınamadı');
  });
  return a;
}

/** Sesli mesajın düğmesine basıldı: çalar, çalıyorsa duraklatır, duraklamışsa kaldığı yerden sürdürür. Aynı anda bir tanesi çalar. */
async function sesBas(id) {
  const x = kopru == null ? null : kopru.bul(id);
  if (x == null || x.dosya == null || !x.dosya.burada) return;
  const a = calarAl();
  if (calar.id === id && calar.adres != null) {
    if (calar.caliyor) a.pause();
    else a.play().catch(() => {});
    return;
  }
  sesDur();
  calar.id = id;
  calar.sure = x.dosya.sure;
  calar.kalan = x.dosya.sure;
  // Dosya depodan okunurken dokunuşun izni kaybolmasın
  a.src = sessiz();
  a.play().catch(() => {});
  let v = null;
  try {
    v = await kopru.dosyaOku(x.dosya);
  } catch (e) {
    v = null;
  }
  if (calar.id !== id) return;
  if (v == null) {
    sesDur();
    bildir('Bu ses bu telefonda yok');
    return;
  }
  calar.adres = URL.createObjectURL(new Blob([v], {type: turu(x.dosya.uzanti, true)}));
  a.src = calar.adres;
  try {
    await a.play();
  } catch (e) {
    if (calar.id !== id || e && e.name === 'AbortError') return;
    gunlukYaz('ses başlamadı: ' + (e && e.name));
    sesDur();
    bildir('Bu ses çalınamadı');
  }
}

function sesDuraklat() {
  if (calar.ses != null && calar.caliyor) calar.ses.pause();
}

function sesDur() {
  const a = calar.ses, u = calar.adres;
  calar.id = '';
  calar.caliyor = false;
  calar.oran = 0;
  calar.adres = null;
  if (a != null) {
    a.pause();
    a.removeAttribute('src');
    a.load();
  }
  if (u != null) URL.revokeObjectURL(u);
  ciz();
}

// ---------------------------------------------------------------------------------------------- sesli mesaj: kaydetme

const KAYIT_CUBUK = 30;

/** Yazı satırının yerine kayıt çubuğu gelir: vazgeç, süre ve akan ses, gönder (KayitCubugu). */
async function kayitBasla() {
  if (kayit != null || kopru == null) return;
  if (!Kaydedici.desteklenir()) {
    bildir('Bu tarayıcı ses kaydedemiyor');
    return;
  }
  if (buyuk) buyut(false);
  el('yazi').blur();
  sesDuraklat();
  const y = {k: new Kaydedici(), basladi: false, durdu: false, sonuc: null, yolla: false, bitti: false, sonCubuk: 0, duzeyler: new Array(KAYIT_CUBUK).fill(-1), kilit: null};
  kayit = y;
  el('kayitSure').textContent = '0:00';
  el('kayitNokta').classList.remove('durdu');
  kayitCubuklari(y);
  el('yazCubugu').hidden = true;
  el('kayit').hidden = false;
  enSona();
  // İzin sorusu beklenirken de dokunuşun içinde başlatılır
  const basla = y.k.baslat((d, ms) => kayitDuzey(y, d, ms));
  try {
    await basla;
    if (y.bitti) {
      // Mikrofon açılana dek vazgeçildi
      y.k.vazgec();
      return;
    }
    y.basladi = true;
    // Kayıt sürerken ekran kararmasın
    if (navigator.wakeLock && navigator.wakeLock.request) navigator.wakeLock.request('screen').then(k => {
      if (y.bitti || y.durdu) k.release().catch(() => {});
      else y.kilit = k;
    }).catch(() => {});
  } catch (e) {
    const ad = e && e.name || '';
    gunlukYaz('mikrofon açılmadı: ' + ad);
    if (!y.bitti) bildir(ad === 'NotAllowedError' || ad === 'SecurityError' ? 'Mikrofon iznini aç' : ad === 'NotFoundError' ? 'Mikrofon bulunamadı' : 'Mikrofon açılmadı');
    kayitBitir(y);
  }
}

function kayitCubuklari(y) {
  const e = el('kayitCubuk');
  if (e.children.length !== KAYIT_CUBUK) {
    e.textContent = '';
    for (let i = 0; i < KAYIT_CUBUK; i++) e.append(oge('i'));
  }
  for (let i = 0; i < KAYIT_CUBUK; i++) {
    const d = y.duzeyler[i], b = e.children[i];
    b.classList.toggle('yok', d < 0);
    b.style.height = Math.round(d < 0 ? 4 : 4 + 26 * d) + 'px';
  }
}

function kayitDuzey(y, d, ms) {
  if (y.durdu || y.bitti) return;
  el('kayitSure').textContent = sure(ms - 499);
  const z = performance.now();
  if (z - y.sonCubuk > 95) {
    // Yeni düzey sağdan girer, eskiler sola kayar
    y.sonCubuk = z;
    y.duzeyler.shift();
    y.duzeyler.push(Math.max(0, Math.min(1, Math.pow(d * 3.2, 0.7))));
    kayitCubuklari(y);
  }
  if (ms >= SES_EN_UZUN - 200) kayitDurdur(y);
}

/** Söz bitti: ses hazırlanır, gönderilmeyi ya da vazgeçilmeyi bekler. Sayfadan çıkılınca da kayıt durur ama kaybolmaz. */
async function kayitDurdur(y) {
  if (y.durdu || y.bitti) return;
  if (!y.basladi) {
    // Mikrofon daha açılmadı: kaydedilmiş bir şey yok
    kayitVazgec();
    return;
  }
  y.durdu = true;
  el('kayitNokta').classList.add('durdu');
  if (y.kilit != null) y.kilit.release().catch(() => {});
  y.kilit = null;
  let s;
  try {
    s = await y.k.durdur();
  } catch (e) {
    gunlukYaz('kayıt olmadı: ' + (e && e.message || e));
    if (!y.bitti) bildir('Kayıt yapılamadı');
    kayitBitir(y);
    return;
  }
  if (y.bitti) return;
  if (s.ms < SES_EN_KISA || s.veri.length === 0) {
    bildir(s.veri.length === 0 ? 'Kayıt yapılamadı' : 'Kayıt çok kısa');
    kayitBitir(y);
    return;
  }
  y.sonuc = s;
  el('kayitSure').textContent = sure(s.ms);
  const e = el('kayitCubuk');
  cubuklar(e, s.dalga, KAYIT_CUBUK, 4, 30);
  if (y.yolla) kayitYolla(y);
}

function kayitGonder() {
  const y = kayit;
  if (y == null || y.bitti || y.yolla) return;
  if (!y.basladi) {
    kayitVazgec();
    bildir('Kayıt çok kısa');
    return;
  }
  y.yolla = true;
  if (y.sonuc != null) kayitYolla(y);
  else kayitDurdur(y);
}

async function kayitYolla(y) {
  const s = y.sonuc;
  let m = null;
  try {
    if (kopru != null) m = await kopru.dosyaYolla(SES, s.veri, s.uzanti, '', s.ms, s.dalga, null);
  } catch (e) {
    gunlukYaz('ses gönderilemedi: ' + (e && e.message || e));
  }
  if (m == null) bildir('Ses gönderilemedi');
  kayitBitir(y);
}

function kayitVazgec() {
  const y = kayit;
  if (y == null || y.bitti) return;
  y.k.vazgec();
  kayitBitir(y);
}

function kayitBitir(y) {
  y.bitti = true;
  if (y.kilit != null) y.kilit.release().catch(() => {});
  y.kilit = null;
  if (kayit !== y) return;
  kayit = null;
  el('kayit').hidden = true;
  el('yazCubugu').hidden = false;
  enSona();
}

// ---------------------------------------------------------------------------------------------- fotoğraf ve video: seçme, bakma, gönderme

function ekAc() {
  if (kopru == null) return;
  el('yazi').blur();
  el('ekBaslik').textContent = Ek.e(saim()) + ' gönder';
  el('perde').hidden = el('ekYaprak').hidden = false;
  el('fotoCekDugme').focus({preventScroll: true});
}

function ekKapat() {
  el('ekYaprak').hidden = true;
  perdeBak();
}

function perdeBak() {
  el('perde').hidden = el('ayar').hidden && el('onay').hidden && el('ekYaprak').hidden;
}

const videoMu = f => /^video\//.test(f.type || '') || !/^image\//.test(f.type || '') && /\.(mp4|mov|m4v|3gp|webm|mkv)$/i.test(f.name || '');

function videoUzanti(f) {
  const t = (f.type || '').toLowerCase(), a = /\.([a-z0-9]{2,5})$/.exec((f.name || '').toLowerCase());
  if (t.includes('quicktime')) return 'mov';
  if (t.includes('mp4')) return 'mp4';
  if (t.includes('webm')) return 'webm';
  if (t.includes('3gpp')) return '3gp';
  return a && ['mp4', 'mov', 'm4v', '3gp', 'webm', 'mkv'].includes(a[1]) ? a[1] : 'mp4';
}

/** Seçilen görüntüler: göndermeden önce son bakış, altında arabada okunacak not (GonderSayfa). Birden çoksa altta sıralanır. */
function onizleAc(dosyalar) {
  if (kopru == null || dosyalar.length === 0) return;
  onizleKapat();
  if (dosyalar.length > 10) bildir('En çok on görüntü birden gider');
  const l = dosyalar.slice(0, 10).map(f => ({dosya: f, video: videoMu(f), adres: URL.createObjectURL(f), kapakAdres: null, not: '', hata: null, bilgi: null, okundu: false, gitti: false}));
  onizleme = {l, secili: -1, bitti: false};
  const sira = el('onizleSira');
  sira.textContent = '';
  sira.hidden = l.length < 2;
  l.forEach((o, i) => {
    const d = oge('button');
    d.type = 'button';
    d.setAttribute('aria-label', (i + 1) + '. görüntü');
    if (!o.video) {
      const r = oge('img');
      r.alt = '';
      r.src = o.adres;
      d.append(r);
    } else {
      d.innerHTML = simge(S.OYNAT, 2, true);
    }
    d.addEventListener('click', () => onizleSec(i));
    sira.append(d);
    onizleOku(onizleme, o, i);
  });
  el('onizleNot').value = '';
  el('onizle').hidden = false;
  onizleSec(0);
}

/** Arka planda: fotoğraf açılır mı bakılır, videonun süresi ve bir karesi alınır. */
async function onizleOku(on, o, i) {
  try {
    if (o.video) {
      if (o.dosya.size > VIDEO_EN_COK) throw new Error('büyük');
      o.bilgi = await videoBilgi(o.dosya);
      if (o.bilgi.ms > VIDEO_EN_UZUN) throw new Error('uzun');
      if (o.bilgi.kapak != null) o.kapakAdres = URL.createObjectURL(new Blob([o.bilgi.kapak], {type: 'image/jpeg'}));
    } else {
      await new Promise((tamam, olmadi) => {
        const r = new Image();
        r.onload = () => r.naturalWidth > 0 ? tamam() : olmadi(new Error('boş'));
        r.onerror = () => olmadi(new Error('açılmadı'));
        r.src = o.adres;
      });
    }
  } catch (e) {
    const n = e && e.message;
    gunlukYaz((o.video ? 'video' : 'fotoğraf') + ' okunamadı: ' + n);
    // Tarayıcı videoyu küçültemez, kısaltamaz: büyük ya da uzun olan gönderilmez
    o.hata = !o.video ? 'Bu fotoğraf açılamadı' : n === 'büyük' ? 'Bu video çok büyük, burada küçültülemiyor. Daha kısa bir video seç.' : n === 'uzun' ? 'Bu video bir dakikadan uzun, burada kısaltılamıyor. Daha kısa bir video seç.' : 'Bu video açılamadı';
  }
  o.okundu = true;
  if (onizleme !== on || on.bitti) return;
  const d = el('onizleSira').children[i];
  if (d && o.video && o.kapakAdres != null) {
    d.textContent = '';
    const r = oge('img');
    r.alt = '';
    r.src = o.kapakAdres;
    d.append(r);
  }
  if (i === on.secili) onizleGoster();
}

function onizleSec(i) {
  const on = onizleme;
  if (on == null || i === on.secili) return;
  if (on.secili >= 0) on.l[on.secili].not = el('onizleNot').value.trim();
  on.secili = i;
  el('onizleNot').value = on.l[i].not;
  notBoy();
  [...el('onizleSira').children].forEach((d, k) => d.classList.toggle('secili', k === i));
  onizleGoster();
}

function onizleGoster() {
  const on = onizleme, o = on.l[on.secili], sahne = el('onizleGoruntu');
  for (const v of sahne.querySelectorAll('video')) v.pause();
  sahne.textContent = '';
  if (o.hata != null) {
    sahne.append(oge('p', 'sahne-yazi', o.hata));
  } else if (o.video) {
    const v = oge('video');
    v.controls = true;
    v.playsInline = true;
    v.preload = 'metadata';
    if (o.kapakAdres != null) v.poster = o.kapakAdres;
    v.src = o.adres;
    sahne.append(v);
  } else {
    const r = oge('img');
    r.alt = 'Gönderilecek fotoğraf';
    r.src = o.adres;
    sahne.append(r);
  }
  const var_ = canli();
  el('onizleBilgi').textContent = o.hata != null ? '' : o.video ? var_ ? 'Video arabada kendiliğinden açılır. Araba gidiyorsa durunca oynar.' : 'Araba kapalı. Çalışınca notun okunur, video araba dururken oynar.'
    : var_ ? 'Fotoğraf arabada kendiliğinden açılır, notun sesli okunur.' : 'Araba kapalı. Çalışınca notun okunur, fotoğraf açılır.';
  el('onizleGonder').disabled = on.l.every(x => x.hata != null);
}

function onizleYolla() {
  const on = onizleme;
  if (on == null || on.bitti || on.l.every(x => x.hata != null)) return;
  // Daha açılmamış olan varsa bir an beklenir
  if (on.l.some(o => !o.okundu)) {
    setTimeout(onizleYolla, 120);
    return;
  }
  on.l[on.secili].not = el('onizleNot').value.trim();
  for (const o of on.l) {
    if (o.hata != null) continue;
    o.gitti = true;
    hazirlananlar.push({id: 'h' + ++hazirlikNo, zaman: Date.now(), dosya: o.dosya, video: o.video, not: o.not, adres: o.video ? o.kapakAdres : o.adres, dosyaAdres: o.adres, ms: o.bilgi ? o.bilgi.ms : 0, kapak: o.bilgi ? o.bilgi.kapak : null,
      uzanti: o.video ? videoUzanti(o.dosya) : 'jpg', hata: null, oran: 0});
  }
  onizleKapat();
  ciz();
  enSona();
  hazirla();
}

function onizleKapat() {
  const on = onizleme;
  if (on == null) return;
  on.bitti = true;
  onizleme = null;
  for (const v of el('onizleGoruntu').querySelectorAll('video')) v.pause();
  el('onizleGoruntu').textContent = '';
  el('onizleSira').textContent = '';
  el('onizleNot').blur();
  el('onizle').hidden = true;
  for (const o of on.l) {
    if (o.gitti) {
      // Videonun kendisi artık gerekmez; küçük resmi yazışmadaki satırda durur
      if (o.video) URL.revokeObjectURL(o.adres);
      continue;
    }
    URL.revokeObjectURL(o.adres);
    if (o.kapakAdres != null) URL.revokeObjectURL(o.kapakAdres);
  }
}

function notBoy() {
  const g = el('onizleNot');
  g.style.height = 'auto';
  g.style.height = Math.min(136, Math.max(56, g.scrollHeight + 2)) + 'px';
}

/** Sıradaki görüntüyü hazırlar ve yola çıkarır: fotoğraf küçültülür, video olduğu gibi gider. */
async function hazirla() {
  if (hazirlikSuruyor || kopru == null) return;
  const h = hazirlananlar.find(x => x.hata == null);
  if (h == null) return;
  hazirlikSuruyor = true;
  try {
    let m;
    if (h.video) {
      const veri = new Uint8Array(await h.dosya.arrayBuffer());
      m = await kopru.dosyaYolla(VIDEO, veri, h.uzanti, h.not, h.ms, '', h.kapak);
    } else {
      const f = await fotoHazirla(h.dosya);
      m = await kopru.dosyaYolla(FOTO, f.veri, 'jpg', h.not, 0, '', f.kapak);
      if (m != null) {
        // Hazırlanan fotoğraf balonda hemen görünür: depodan yeniden okunmaz
        const a = adresi(m.id);
        a.tam = URL.createObjectURL(new Blob([f.veri], {type: 'image/jpeg'}));
        a.oran = f.boy / f.en;
        a.isteniyor = true;
      }
    }
    if (m == null) throw new Error('saklanamadı');
    if (h.video && m != null && h.oran > 0) adresi(m.id).oran = h.oran;
    hazirlikBirak(h);
  } catch (e) {
    gunlukYaz('görüntü hazırlanamadı: ' + (e && e.message || e));
    h.hata = h.video ? 'Bu video hazırlanamadı' : 'Bu fotoğraf hazırlanamadı';
  }
  hazirlikSuruyor = false;
  ciz();
  hazirla();
}

function hazirlikBirak(h) {
  const i = hazirlananlar.indexOf(h);
  if (i >= 0) hazirlananlar.splice(i, 1);
  for (const u of [h.adres, h.dosyaAdres]) if (u) URL.revokeObjectURL(u);
  h.dosya = null;
}

/** Olmayan bir hazırlık satırı dokununca kaldırılır. */
function hazirlikSil(h) {
  hazirlikBirak(h);
  ciz();
}

// ---------------------------------------------------------------------------------------------- fotoğraf ve video: büyük bakış

async function buyukAc(id) {
  const x = kopru == null ? null : kopru.bul(id);
  if (x == null || x.dosya == null || !x.dosya.burada) return;
  sesDuraklat();
  const ic = el('buyukIc'), v = x.tur === VIDEO;
  buyukKapat();
  let veri = null;
  try {
    veri = await kopru.dosyaOku(x.dosya);
  } catch (e) {
    veri = null;
  }
  if (veri == null) {
    bildir(v ? 'Bu video bu telefonda yok' : 'Bu fotoğraf bu telefonda yok');
    return;
  }
  buyukAdres = URL.createObjectURL(new Blob([veri], {type: turu(x.dosya.uzanti, false)}));
  if (v) {
    const g = oge('video');
    g.controls = true;
    g.playsInline = true;
    g.autoplay = true;
    const a = adresler.get(id);
    if (a && a.kapak) g.poster = a.kapak;
    g.addEventListener('error', () => {
      if (!ic.contains(g)) return;
      ic.textContent = '';
      ic.append(oge('p', 'sahne-yazi', 'Bu video bu telefonda oynatılamıyor'));
    });
    g.src = buyukAdres;
    ic.append(g);
  } else {
    const r = oge('img');
    r.alt = x.yazi !== '' ? x.yazi : 'Fotoğraf';
    r.src = buyukAdres;
    ic.append(r);
  }
  el('buyukGoruntu').hidden = false;
  el('buyukKapat').focus({preventScroll: true});
  // Saim'in gönderdiği açıldı: araba bilir
  if (x.kim === SAIM && x.acildi === 0) kopru.acildi(id);
}

function buyukKapat() {
  const ic = el('buyukIc');
  for (const v of ic.querySelectorAll('video')) {
    v.pause();
    v.removeAttribute('src');
    v.load();
  }
  ic.textContent = '';
  el('buyukGoruntu').hidden = true;
  if (buyukAdres != null) URL.revokeObjectURL(buyukAdres);
  buyukAdres = null;
}

// ---------------------------------------------------------------------------------------------- yapraklar

function ayarAc() {
  el('nida').value = nida();
  el('saim').value = saim();
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const kurulu = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  el('anaEkran').hidden = kurulu;
  el('anaEkranYazi').textContent = ios ? 'Safari’de Paylaş’a, sonra “Ana Ekrana Ekle”ye dokun. Simgesinden açınca tam ekran, uygulama gibi çalışır.'
    : 'Tarayıcının menüsünden “Ana ekrana ekle”yi ya da “Uygulamayı yükle”yi seç. Simgesinden açınca uygulama gibi çalışır.';
  el('surum').textContent = 'Bizim Yol web ' + SURUM;
  el('surum').dataset.acik = '';
  el('yazi').blur();
  el('perde').hidden = el('ayar').hidden = false;
  cizAyar();
}

function ayarKapat() {
  adlariKaydet();
  el('ayar').hidden = true;
  perdeBak();
}

function adlariKaydet() {
  const n = el('nida').value.trim(), s = el('saim').value.trim();
  if (n !== '' && n !== nida()) {
    depo.ayarYaz('nida', n);
    if (kopru != null) kopru.adim(n);
  }
  if (s !== '' && s !== saim()) {
    depo.ayarYaz('saim', s);
    depo.ayarYaz('saimElle', true);
  }
  ciz();
}

let onayIs = null;
function onayAc(b, yazi, evet, tehlike, is) {
  el('onayBaslik').textContent = b;
  el('onayYazi').textContent = yazi;
  el('onayEvet').textContent = evet;
  el('onayEvet').className = 'buyuk ' + (tehlike ? 'tehlike' : 'ana');
  onayIs = is;
  el('perde').hidden = el('onay').hidden = false;
  el('onayHayir').focus();
}

function onayKapat(yap) {
  el('onay').hidden = true;
  perdeBak();
  const is = onayIs;
  onayIs = null;
  if (yap && is) is();
}

// ---------------------------------------------------------------------------------------------- olaylar

function kodDuzenle() {
  const g = el('kod'), ham = g.value.toUpperCase().replace(/[^0-9A-ZİI]/g, '').substring(0, 16);
  g.value = ham.replace(/(.{4})(?=.)/g, '$1 ');
  el('kodHata').hidden = true;
}

function baglaTikla() {
  const kod = Kod.duzelt(el('kod').value);
  if (kod == null) {
    el('kodHata').hidden = false;
    el('kod').focus();
    return;
  }
  el('kod').blur();
  esle(kod);
}

function gonder() {
  const g = el('yazi'), s = g.value.trim();
  if (kopru == null || s === '') return;
  kopru.yaz(s);
  g.value = '';
  yaziBoy();
  g.focus({preventScroll: true});
}

let yaziVar = null;
/** Yazı yokken mikrofon, yazınca gönder (AnaSayfa.dugmeBak). */
function dugmeBak() {
  const b = el('yazi').value.trim() !== '';
  if (b === yaziVar) return;
  yaziVar = b;
  const d = el('gonder');
  d.innerHTML = b ? simge(S.GONDER, 2.4) : simge(S.MIK, 2.1);
  d.setAttribute('aria-label', b ? 'Gönder' : 'Sesli mesaj kaydet');
}

function yaziBoy() {
  const g = el('yazi');
  g.style.height = 'auto';
  g.style.height = Math.min(136, g.scrollHeight) + 'px';
  dugmeBak();
}

function boy() {
  const v = window.visualViewport, h = v ? v.height : innerHeight;
  // Ekran dönünce ya da pencere daralınca "en uzun hâl" baştan ölçülür
  if (innerWidth !== sonEn) {
    sonEn = innerWidth;
    enYuksek = 0;
  }
  enYuksek = Math.max(enYuksek, h);
  document.documentElement.style.setProperty('--yukseklik', h + 'px');
  el('uygulama').style.top = (v ? v.offsetTop : 0) + 'px';
  yerlestir();
}

function gorunurluk() {
  clearTimeout(arkaSaat);
  haritaYap(h => h.gorunur(!document.hidden));
  if (document.hidden) {
    gizlendi = Date.now();
    // Uygulamadan çıkılırsa kayıt durur ama kaybolmaz: dönünce gönderilir ya da vazgeçilir
    if (kayit != null) kayitDurdur(kayit);
    sesDuraklat();
    izleBak();
    // Arka planda kalırsa araba boşuna beklemesin: bilerek çıkılır. Tarayıcı sayfayı daha önce uyutursa aktarıcı bir buçuk dakikada fark eder.
    // Görüntü hazırlanırken ya da giderken beklenir: yarıda kalmasın
    arkaSaat = setTimeout(() => {
      if (document.hidden && kopru != null && aday == null && !mesgul()) kopru.hemenAyril();
    }, 20000);
    return;
  }
  const a = anahtar();
  if (kopru != null && kopru.bitti || kopru != null && aday == null && Date.now() - gizlendi > 20000 && !mesgul()) {
    // Uzun süre arkada kaldı: yuvalar ölmüş olabilir, baştan kurulur
    if (a != null) kopruKur(a);
  } else if (kopru != null) {
    kopru.yokla();
  }
  haritaBak();
  goruldu();
  ciz();
}

/** Gönderilecek dosya var mı: varken sayfa arkaya gitse de bağlantı bilerek kesilmez. */
function mesgul() {
  if (hazirlikSuruyor || hazirlananlar.some(h => h.hata == null)) return true;
  if (kopru == null || !kopru.bagli() || !canli()) return false;
  return kopru.gorunen.some(m => m.kim === NIDA && m.dosya != null && m.dosya.yuzde < 100 && m.acildi === 0 && m.okundu === 0);
}

function esc() {
  if (!el('buyukGoruntu').hidden) buyukKapat();
  else if (!el('onizle').hidden) onizleKapat();
  else if (!el('onay').hidden) onayKapat(false);
  else if (!el('ekYaprak').hidden) ekKapat();
  else if (!el('ayar').hidden) ayarKapat();
  else if (kayit != null) kayitVazgec();
  else if (buyuk) buyut(false);
}

async function basla() {
  el('esleLogo').innerHTML = logo('by-yol-1');
  el('anaLogo').innerHTML = logo('by-yol-2');
  el('ayarAc').innerHTML = simge(S.AYAR);
  el('ayarKapat').innerHTML = simge(S.CARPI);
  el('kartSimge').innerHTML = simge(S.ARABA, 1.9);
  el('kilitSimge').innerHTML = simge(S.KILIT, 1.9);
  el('buyut').innerHTML = simge(S.BUYUT, 2.1);
  el('haritaGeri').innerHTML = simge(S.GERI);
  el('ortala').innerHTML = simge(S.KONUM);
  el('tarifSimge').innerHTML = simge(S.YON, 2);
  el('panelYazSimge').innerHTML = simge(S.MESAJ, 2);
  el('ekle').innerHTML = simge(S.KAMERA, 1.9);
  el('kayitVazgec').innerHTML = simge(S.CARPI, 2.2);
  el('kayitGonder').innerHTML = simge(S.GONDER, 2.4);
  el('fotoCekSimge').innerHTML = simge(S.KAMERA, 1.9);
  el('videoCekSimge').innerHTML = simge(S.VIDEO, 1.9);
  el('galeriSimge').innerHTML = simge(S.GALERI, 1.9);
  el('onizleGeri').innerHTML = simge(S.CARPI);
  el('onizleGonder').innerHTML = simge(S.GONDER, 2.4);
  el('buyukKapat').innerHTML = simge(S.CARPI);
  dugmeBak();
  try {
    depo = await Depo.ac();
  } catch (e) {
    // Kalıcı depo yok (bazı gizli sekmeler): bellekte çalışır
    kalici = false;
    const b = new BellekDepo(), ayarlar = new Map();
    b.ayar = (ad, yoksa) => ayarlar.has(ad) ? ayarlar.get(ad) : yoksa;
    b.ayarYaz = (ad, d) => void ayarlar.set(ad, d);
    b.ayarSil = ad => void ayarlar.delete(ad);
    b.konumYaz = j => void ayarlar.set('konum', j);
    depo = b;
  }
  el('kod').addEventListener('input', kodDuzenle);
  el('kod').addEventListener('keydown', e => {
    if (e.key === 'Enter') baglaTikla();
  });
  el('bagla').addEventListener('click', baglaTikla);
  el('esleIptal').addEventListener('click', () => {
    esleBitir();
    ciz();
  });
  el('esleAyrinti').addEventListener('click', () => {
    el('esleGunluk').hidden = !el('esleGunluk').hidden;
  });
  el('esleYeniden').addEventListener('click', () => {
    el('esleGunluk').hidden = true;
    es = 'YOK';
    ciz();
    setTimeout(() => el('kod').focus(), 50);
  });
  el('esleVazgec').addEventListener('click', () => {
    esleAcik = false;
    ciz();
  });
  el('ayarAc').addEventListener('click', ayarAc);
  el('ayarKapat').addEventListener('click', ayarKapat);
  el('perde').addEventListener('click', () => {
    if (!el('onay').hidden) onayKapat(false);
    else if (!el('ekYaprak').hidden) ekKapat();
    else ayarKapat();
  });
  el('nida').addEventListener('change', adlariKaydet);
  el('saim').addEventListener('change', adlariKaydet);
  el('temizle').addEventListener('click', () => onayAc('Sohbet temizlensin mi?', 'Bu telefondaki yazışma silinir. Arabadaki yazışma durur.', 'Temizle', true, () => {
    if (kopru != null) kopru.temizle(kopru.gorunen.slice());
  }));
  el('yenidenBagla').addEventListener('click', () => {
    ayarKapat();
    if (buyuk) buyut(false, true);
    if (kayit != null) kayitVazgec();
    esleAcik = true;
    ciz();
    setTimeout(() => el('kod').focus(), 50);
  });
  el('onayHayir').addEventListener('click', () => onayKapat(false));
  el('onayEvet').addEventListener('click', () => onayKapat(true));
  el('surum').addEventListener('click', () => {
    // Sorun olursa bakmak için: bağlantı günlüğü (mesajların yazısı günlükte yoktur)
    const p = el('surum');
    p.textContent = p.dataset.acik ? 'Bizim Yol web ' + SURUM : 'Bizim Yol web ' + SURUM + '\n' + (kopru ? kopru.durum() + '\n' : '') + 'harita: ' + haritaDurum + '\n' + gunluk.slice(-40).join('\n');
    p.style.whiteSpace = 'pre-wrap';
    p.dataset.acik = p.dataset.acik ? '' : '1';
  });
  el('yazi').addEventListener('input', yaziBoy);
  el('yazi').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      gonder();
    }
  });
  // Klavye açılıp kapanırken harita ile yazışmanın payı yeniden ölçülür
  el('yazi').addEventListener('focus', () => setTimeout(yerlestir, 60));
  el('yazi').addEventListener('blur', () => setTimeout(yerlestir, 60));
  el('gonder').addEventListener('click', () => {
    if (yaziVar) gonder();
    else kayitBasla();
  });
  el('kayitVazgec').addEventListener('click', kayitVazgec);
  el('kayitGonder').addEventListener('click', kayitGonder);

  // fotoğraf ve video: dosya seçici dokunuşun içinde açılmalıdır
  el('ekle').addEventListener('click', ekAc);
  for (const [dugme, giris] of [['fotoCekDugme', 'fotoCek'], ['videoCekDugme', 'videoCek'], ['galeriDugme', 'galeri']]) {
    el(dugme).addEventListener('click', () => {
      el(giris).click();
      ekKapat();
    });
    el(giris).addEventListener('change', () => {
      const l = [...el(giris).files];
      el(giris).value = '';
      onizleAc(l);
    });
  }
  el('onizleGeri').addEventListener('click', onizleKapat);
  el('onizleGonder').addEventListener('click', onizleYolla);
  el('onizleNot').addEventListener('input', notBoy);
  el('onizleNot').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      el('onizleNot').blur();
    }
  });
  el('buyukKapat').addEventListener('click', buyukKapat);

  // harita
  el('haritaDokun').addEventListener('click', () => buyut(true));
  el('kart').addEventListener('click', () => buyut(true));
  el('haritaGeri').addEventListener('click', () => buyut(false));
  el('panelYaz').addEventListener('click', () => buyut(false));
  el('ortala').addEventListener('click', () => haritaYap(h => h.ortala(true)));
  el('tarif').addEventListener('click', tarifAc);
  // Eski iPhone'larda bu dinleyicinin yalnız eski adı vardır: olmaması uygulamanın açılmasını engellemesin
  const gorunum = matchMedia('(prefers-color-scheme: dark)');
  if (gorunum.addEventListener) gorunum.addEventListener('change', haritaYenile);
  else if (gorunum.addListener) gorunum.addListener(haritaYenile);
  if (window.ResizeObserver) {
    new ResizeObserver(() => haritaYap(h => h.boyut())).observe(el('harita'));
    const olc = new ResizeObserver(() => {
      if (oranCan === 0 || oran === 0 || oran === 1) oranla();
    });
    olc.observe(el('yaprak'));
    olc.observe(el('panel'));
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') esc();
  });
  document.addEventListener('visibilitychange', gorunurluk);
  addEventListener('pagehide', () => {
    if (kayit != null) kayitVazgec();
    if (kopru != null && aday == null) kopru.hemenAyril();
  });
  addEventListener('pageshow', e => {
    if (e.persisted) gorunurluk();
  });
  addEventListener('online', () => {
    if (kopru != null) kopru.agDegisti(true);
    haritaBak();
    ciz();
  });
  addEventListener('offline', () => {
    if (kopru != null) kopru.agDegisti(false);
    ciz();
  });
  if (window.visualViewport) {
    visualViewport.addEventListener('resize', boy);
    visualViewport.addEventListener('scroll', boy);
  }
  addEventListener('resize', boy);
  boy();
  // Başlıktaki "Bağlanıyor" ve "…den beri" kendiliğinden tazelensin
  setInterval(() => {
    if (!document.hidden && !el('ana').hidden) cizBaslik();
  }, 5000);
  const a = anahtar();
  if (a != null) await kopruKur(a);
  ciz();
  if ((location.protocol === 'https:' || location.hostname === 'localhost') && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

basla();
