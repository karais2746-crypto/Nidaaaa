// Bizim Yol'un tarayıcıdaki telefon uygulaması. Android uygulamasının (telefon/Merkez, EsleSayfa, AnaSayfa, Sohbet, AyarSayfa)
// davranışını ve yazılarını izler. Aşama 1: arabadaki kodla bağlanma ve yazışma.
import {Kod, Eslesme, Kopru, ORTAK, ayarWeb, BellekDepo, NIDA, SAIM, YAZI, SES, FOTO, VIDEO, OLAY} from './kopru.js';
import {Depo} from './depo.js';

const SURUM = '0.1.3';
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
};

function simge(d, kalinlik = 2) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${kalinlik}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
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
function sunucular() {
  const yerel = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const a = yerel ? new URLSearchParams(location.search).get('aktarici') : null;
  return a ? a.split(',') : ORTAK;
}

const nida = () => depo.ayar('nida', 'Nida');
const saim = () => depo.ayar('saim', 'Saim');
const anahtar = () => Kod.metinden(depo.ayar('anahtar', null));
/** Yazışma ekranda mı: ekrandaysa gelen yazı okunmuş sayılır. */
const onde = () => document.visibilityState === 'visible' && !el('ana').hidden;
const canli = () => kopru != null && kopru.karsiVar() && !kopru.karsiUyku();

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
  konum() {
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
    } catch (e) {
      gunlukYaz('HATA köprü kurulamadı: ' + e);
    }
    ciz();
  });
  return kuruluyor;
}

/** Ekrandaki yazılar okunmuş sayılır. Sesli mesaj dinlenince sayılır. */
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
  el('esle').hidden = !esleGoster;
  el('ana').hidden = esleGoster;
  if (esleGoster) cizEsle(bagliAraba);
  else {
    cizBaslik();
    cizSohbet();
  }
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

/** Ekranın başlığı ve altındaki satır (Merkez.baslik). */
function baslik() {
  const k = kopru, s = saim();
  if (k == null) return ['Bizim Yol', '', false];
  if (!navigator.onLine) return ['Telefonda internet yok', 'Gelince kendiliğinden bağlanır', false];
  // Tarayıcı her açılışta baştan bağlanır: bağlanana ve arabanın hâli belli olana dek eski hâl gösterilmez
  if (!k.bagli()) return ['Bağlanıyor', '', false];
  if (canli()) {
    if (!k.karsiKonumAcik()) return ['Konum kapalı', s + ' konum paylaşımını kapattı', true];
    return [s + (k.karsiYolda() ? ' yolda' : ' durdu'), 'Araba açık, yazdığın hemen okunur', true];
  }
  if (!k.karsiVar() && Date.now() - bagliAni < 1500) return ['Bağlanıyor', '', false];
  const son = Math.max(k.karsiSon(), depo.ayar('karsiSon', 0));
  if (depo.ayar('durum', '') === 'YOLDA' && !k.karsiAyrildi() && son > 0 && Date.now() - son < 5 * 60000) return ['Bağlantı koptu', 'Son haber ' + saat(son), false];
  return ['Araba park halinde', son > 0 ? beri(son) : 'Yazdıkların araba çalışınca okunur', false];
}

function cizBaslik() {
  const [b, a, acik] = baslik();
  el('baslik').textContent = b;
  el('altBaslik').textContent = a;
  el('kartSimge').classList.toggle('kapali', !acik);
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

/** Bu aşamada açılamayan türler için balondaki yazı. */
function ekYazisi(x) {
  const s = x.dosya != null && x.dosya.sure > 0 ? ' · ' + sure(x.dosya.sure) : '';
  if (x.tur === SES) return 'Sesli mesaj' + s;
  if (x.tur === FOTO) return 'Fotoğraf' + (x.yazi !== '' ? ': ' + x.yazi : '');
  if (x.tur === VIDEO) return 'Video' + s + (x.yazi !== '' ? ': ' + x.yazi : '');
  return x.yazi;
}

const satirlar = new Map();
let sonSayi = 0;

function cizSohbet() {
  const kutu = el('sohbet'), l = kopru == null ? [] : kopru.gorunen;
  const dipte = kutu.scrollHeight - kutu.scrollTop - kutu.clientHeight < 90;
  let sonNida = '';
  for (let i = l.length - 1; i >= 0 && sonNida === ''; i--) if (l[i].kim === NIDA) sonNida = l[i].id;
  const b = kopru != null && kopru.bagli(), c = canli();
  const var_ = new Set();
  let onceki = null, oncekiGun = 0;
  if (l.length === 0) {
    if (!kutu.querySelector('.bos')) {
      kutu.textContent = '';
      satirlar.clear();
      const d = document.createElement('div');
      d.className = 'bos';
      const g = document.createElement('strong');
      g.textContent = 'Henüz yazışma yok';
      d.append(g, 'Yazdığın arabada sesli okunur, cevabı buraya gelir.');
      kutu.append(d);
    }
    sonSayi = 0;
    return;
  }
  const bos = kutu.querySelector('.bos');
  if (bos) bos.remove();
  for (const x of l) {
    const gn = gunNo(new Date(x.zaman));
    if (gn !== oncekiGun) {
      const ad = 'gun-' + gn;
      let g = satirlar.get(ad);
      if (!g) {
        g = {e: document.createElement('div'), imza: ''};
        g.e.className = 'gun';
        satirlar.set(ad, g);
      }
      g.e.textContent = gunAdi(x.zaman);
      var_.add(ad);
      yerlestir(kutu, g.e, onceki);
      onceki = g.e;
      oncekiGun = gn;
    }
    const benim = x.kim === NIDA;
    const d = x.tur === OLAY ? null : benim ? x.okundu > 0 && x.id !== sonNida ? [null, saat(x.zaman)] : durumu(x) : [null, saat(x.zaman)];
    const imza = [x.tur, x.yazi.length, x.ulasti > 0, x.okundu, x.acildi, x.okunuyor, x.sessiz, x.dosya ? x.dosya.yuzde : '', d ? d[1] : '', b, c].join('|');
    let s = satirlar.get(x.id);
    if (!s) {
      s = {e: document.createElement('div'), imza: ''};
      satirlar.set(x.id, s);
    }
    if (s.imza !== imza) {
      s.imza = imza;
      s.e.textContent = '';
      if (x.tur === OLAY) {
        s.e.className = 'olay';
        s.e.textContent = x.yazi + ' ' + saat(x.zaman);
      } else {
        s.e.className = 'satir ' + (benim ? 'ben' : 'o');
        const balon = document.createElement('div');
        balon.className = 'balon' + (x.tur === YAZI ? '' : ' ek');
        balon.textContent = x.tur === YAZI ? x.yazi : ekYazisi(x);
        const alt = document.createElement('div');
        alt.className = 'alt';
        if (d[0]) alt.innerHTML = simge(d[0], 2.2);
        alt.append(d[1]);
        s.e.append(balon, alt);
      }
    }
    var_.add(x.id);
    yerlestir(kutu, s.e, onceki);
    onceki = s.e;
  }
  for (const [id, s] of satirlar) {
    if (var_.has(id)) continue;
    s.e.remove();
    satirlar.delete(id);
  }
  if (l.length !== sonSayi && (dipte || l.length > sonSayi && l[l.length - 1].kim === NIDA) || sonSayi === 0) kutu.scrollTop = kutu.scrollHeight;
  sonSayi = l.length;
}

/** Öğeyi verilen öğeden hemen sonraya koyar; zaten oradaysa dokunmaz. */
function yerlestir(kutu, e, onceki) {
  const olmasiGereken = onceki ? onceki.nextSibling : kutu.firstChild;
  if (olmasiGereken !== e) kutu.insertBefore(e, olmasiGereken);
}

function cizAyar() {
  const hal = kopru == null || !kopru.bagli() ? 'Bağlantı bekleniyor' : canli() ? 'Arabaya bağlı' : 'Araba şu an kapalı';
  el('ayarHal').textContent = hal;
  el('ayarNokta').className = 'nokta' + (hal === 'Arabaya bağlı' ? ' acik' : hal === 'Araba şu an kapalı' ? ' bekler' : '');
  el('nidaNot').textContent = 'Mesajın “' + nida() + ' yazdı” diye okunur.';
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
  el('perde').hidden = el('ayar').hidden = false;
  cizAyar();
}

function ayarKapat() {
  adlariKaydet();
  el('ayar').hidden = true;
  if (el('onay').hidden) el('perde').hidden = true;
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
  if (el('ayar').hidden) el('perde').hidden = true;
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

function yaziBoy() {
  const g = el('yazi');
  g.style.height = 'auto';
  g.style.height = Math.min(136, g.scrollHeight) + 'px';
  el('gonder').disabled = g.value.trim() === '';
}

function boy() {
  const v = window.visualViewport;
  document.documentElement.style.setProperty('--yukseklik', (v ? v.height : innerHeight) + 'px');
  el('uygulama').style.top = (v ? v.offsetTop : 0) + 'px';
}

function gorunurluk() {
  clearTimeout(arkaSaat);
  if (document.hidden) {
    gizlendi = Date.now();
    // Arka planda kalırsa araba boşuna beklemesin: bilerek çıkılır. Tarayıcı sayfayı daha önce uyutursa aktarıcı bir buçuk dakikada fark eder
    arkaSaat = setTimeout(() => {
      if (document.hidden && kopru != null && aday == null) kopru.hemenAyril();
    }, 20000);
    return;
  }
  const a = anahtar();
  if (kopru != null && kopru.bitti || kopru != null && aday == null && Date.now() - gizlendi > 20000) {
    // Uzun süre arkada kaldı: yuvalar ölmüş olabilir, baştan kurulur
    if (a != null) kopruKur(a);
  } else if (kopru != null) {
    kopru.yokla();
  }
  goruldu();
  ciz();
}

async function basla() {
  el('esleLogo').innerHTML = logo('by-yol-1');
  el('anaLogo').innerHTML = logo('by-yol-2');
  el('ayarAc').innerHTML = simge(S.AYAR);
  el('ayarKapat').innerHTML = simge(S.CARPI);
  el('gonder').innerHTML = simge(S.GONDER, 2.4);
  el('kartSimge').innerHTML = simge(S.ARABA, 1.9);
  el('kilitSimge').innerHTML = simge(S.KILIT, 1.9);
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
    else ayarKapat();
  });
  el('nida').addEventListener('change', adlariKaydet);
  el('saim').addEventListener('change', adlariKaydet);
  el('temizle').addEventListener('click', () => onayAc('Sohbet temizlensin mi?', 'Bu telefondaki yazışma silinir. Arabadaki yazışma durur.', 'Temizle', true, () => {
    if (kopru != null) kopru.temizle(kopru.gorunen.slice());
  }));
  el('yenidenBagla').addEventListener('click', () => {
    ayarKapat();
    esleAcik = true;
    ciz();
    setTimeout(() => el('kod').focus(), 50);
  });
  el('onayHayir').addEventListener('click', () => onayKapat(false));
  el('onayEvet').addEventListener('click', () => onayKapat(true));
  el('surum').addEventListener('click', () => {
    // Sorun olursa bakmak için: bağlantı günlüğü (mesajların yazısı günlükte yoktur)
    const p = el('surum');
    p.textContent = p.dataset.acik ? 'Bizim Yol web ' + SURUM : 'Bizim Yol web ' + SURUM + '\n' + (kopru ? kopru.durum() + '\n' : '') + gunluk.slice(-40).join('\n');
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
  el('gonder').addEventListener('click', gonder);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!el('onay').hidden) onayKapat(false);
    else if (!el('ayar').hidden) ayarKapat();
  });
  document.addEventListener('visibilitychange', gorunurluk);
  addEventListener('pagehide', () => {
    if (kopru != null && aday == null) kopru.hemenAyril();
  });
  addEventListener('pageshow', e => {
    if (e.persisted) gorunurluk();
  });
  addEventListener('online', () => {
    if (kopru != null) kopru.agDegisti(true);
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
