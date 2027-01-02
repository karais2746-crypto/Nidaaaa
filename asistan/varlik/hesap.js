// Hesap sayfasının davranışı: giriş, kayıt, hesabım.
import { ayarli, girisli, kullanici, kayitOl, girisYap, cikisYap, profilim, adDegistir, adrestenOturum, okunmamislar, kodDogrula } from './arka.js?v=10';

let girisYeni = false; // bu sayfada şimdi mi giriş yapıldı?

const bul = (s) => document.querySelector(s);
const hepsi = (s) => [...document.querySelectorAll(s)];

const HATA_SOZU = {
  'bilgi-yanlis': 'E-posta ya da şifre yanlış.',
  kayitli: 'Bu e-postayla bir hesap zaten var. Giriş yapmayı dene.',
  'sifre-zayif': 'Şifre çok zayıf. En az 8 karakter olsun, kolay tahmin edilmesin.',
  'eposta-gecersiz': 'E-posta adresi geçerli görünmüyor.',
  'onay-bekliyor': 'E-postanı henüz onaylamamışsın. Sana gelen bağlantıya dokun.',
  'posta-gitmez': 'Bu e-posta adresine şu an onay postası gönderilemiyor.',
  engelli: 'Bu hesap durdurulmuş.',
  'kayit-kapali': 'Yeni kayıt şu an kapalı.',
  'cok-istek': 'Çok fazla deneme yapıldı. Birkaç dakika sonra yeniden dene.',
  'kod-yanlis': 'Kod yanlış ya da süresi geçmiş. Uygulamadaki yeni kodu yaz.',
  ag: 'Sunucuya ulaşılamadı. İnternetini kontrol et.',
  ayarsiz: 'Hesaplar henüz açık değil.',
};
const hataSozu = (e) => HATA_SOZU[e && e.kod] || 'Bir şey ters gitti. Biraz sonra yeniden dene.';

function goster(hal) {
  for (const b of hepsi('[data-hal]')) b.hidden = b.dataset.hal !== hal;
  window.scrollTo(0, 0);
  const baslik = bul(`[data-hal="${hal}"] h1`);
  if (baslik) baslik.focus({ preventScroll: true });
}

function hata(secici, yazi) {
  const e = bul(secici);
  e.hidden = !yazi;
  e.textContent = yazi || '';
}

/** Gönder düğmesini iş sürerken kilitler; iş bitince eski yazısına döndürür. */
async function mesgul(dugme, suren, is) {
  const eski = dugme.textContent;
  dugme.disabled = true;
  dugme.textContent = suren;
  try {
    return await is();
  } finally {
    dugme.disabled = false;
    dugme.textContent = eski;
  }
}

const epostaMi = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

function isaretle(alan, kotu) {
  if (kotu) alan.setAttribute('aria-invalid', 'true');
  else alan.removeAttribute('aria-invalid');
  return kotu;
}

// ------------------------------------------------------------------ hesabım

/** Destek hattından ya da panelden gelindiyse girişten sonra oraya dönülür (yalnız bu sayfalar). */
const DONUS = { hat: '../hat/', yonetici: '../yonetici/', kullanicilar: '../yonetici/kullanicilar/', surumler: '../yonetici/surumler/', izinler: '../yonetici/izinler/', uygulamalar: '../yonetici/uygulamalar/' }[new URLSearchParams(location.search).get('donus')];

function okunmamisGoster(secici, sayi, yazi) {
  const e = bul(secici);
  e.hidden = !sayi;
  e.textContent = sayi ? yazi : '';
}

async function hesabiAc() {
  goster('yukleniyor');
  let p;
  try {
    p = await profilim();
  } catch (e) {
    if (e.kod === 'oturum-yok') {
      goster('giris');
      return;
    }
    bul('#hata-yazi').textContent = e.kod === 'ag' ? 'İnternetini kontrol et, sonra yeniden dene.' : hataSozu(e);
    goster('hata');
    return;
  }
  if (DONUS && girisYeni) {
    location.replace(DONUS);
    return;
  }
  const k = kullanici();
  const ad = (p.ad || '').trim();
  bul('#merhaba').textContent = ad ? 'Merhaba, ' + ad : 'Merhaba';
  bul('#bas-harf').textContent = (ad || k.eposta || '?').trim().charAt(0).toLocaleUpperCase('tr');
  bul('#hesap-eposta').textContent = k.eposta;
  const yonetici = p.rol === 'yonetici' && p.durum === 'etkin';
  bul('#rol-rozet').hidden = !yonetici;
  bul('#kutu-yonetici').hidden = !yonetici;
  bul('#engel-uyari').hidden = p.durum !== 'engelli';
  bul('#kutu-destek').hidden = p.durum === 'engelli';
  bul('#ad').value = ad;
  bul('#ad-durum').textContent = '';
  hata('#ad-hata', '');
  goster('hesap');
  // Okunmamış işaretleri sonradan gelir; gelmezse sayfa onlarsız da çalışır
  okunmamisGoster('#destek-okunmamis', 0);
  okunmamisGoster('#yonetici-okunmamis', 0);
  if (p.durum === 'etkin') okunmamislar(false).then((n) => okunmamisGoster('#destek-okunmamis', n, 'Yeni cevap var')).catch(() => {});
  if (yonetici) okunmamislar(true).then((n) => okunmamisGoster('#yonetici-okunmamis', n, n + ' okunmamış yazışma')).catch(() => {});
}

// ------------------------------------------------------------------ formlar

bul('#giris-form').addEventListener('submit', async (o) => {
  o.preventDefault();
  const eposta = bul('#giris-eposta'), sifre = bul('#giris-sifre');
  const kotu = [isaretle(eposta, !epostaMi(eposta.value.trim())), isaretle(sifre, sifre.value === '')];
  if (kotu.some(Boolean)) {
    hata('#giris-hata', kotu[0] ? 'E-posta adresini kontrol et.' : 'Şifreni yaz.');
    return;
  }
  hata('#giris-hata', '');
  let sonuc;
  try {
    sonuc = await mesgul(bul('#giris-dugme'), 'Giriş yapılıyor…', () => girisYap({ eposta: eposta.value.trim(), sifre: sifre.value }));
  } catch (e) {
    sifre.value = '';
    hata('#giris-hata', hataSozu(e));
    return;
  }
  bul('#giris-form').reset();
  girisYeni = true;
  if (sonuc.kodGerek) {
    kodGerek = sonuc.kodGerek;
    hata('#kod-hata', '');
    goster('kod');
    bul('#kod').focus();
    return;
  }
  await hesabiAc();
});

let kodGerek = null; // şifre doğru, kod bekleniyor: { id, jeton } (yalnız bu sayfada durur)
bul('#kod-form').addEventListener('submit', async (o) => {
  o.preventDefault();
  const alan = bul('#kod'), kod = alan.value.replace(/\s/g, '');
  if (bul('#kod-dugme').disabled) return;
  if (isaretle(alan, !/^\d{6}$/.test(kod))) {
    hata('#kod-hata', '6 haneli kodu yaz.');
    return;
  }
  hata('#kod-hata', '');
  try {
    await mesgul(bul('#kod-dugme'), 'Doğrulanıyor…', () => kodDogrula(kodGerek.id, kod, kodGerek.jeton));
  } catch (e) {
    alan.value = '';
    if (e.kod === 'oturum-yok') {
      goster('giris');
      hata('#giris-hata', 'Çok bekledin, yeniden giriş yap.');
    } else hata('#kod-hata', hataSozu(e));
    return;
  }
  kodGerek = null;
  alan.value = '';
  await hesabiAc();
});

bul('#kayit-form').addEventListener('submit', async (o) => {
  o.preventDefault();
  const ad = bul('#kayit-ad'), eposta = bul('#kayit-eposta'), sifre = bul('#kayit-sifre');
  const kotu = [isaretle(ad, ad.value.trim() === ''), isaretle(eposta, !epostaMi(eposta.value.trim())), isaretle(sifre, sifre.value.length < 8)];
  if (kotu.some(Boolean)) {
    hata('#kayit-hata', kotu[0] ? 'Adını yaz.' : kotu[1] ? 'E-posta adresini kontrol et.' : 'Şifre en az 8 karakter olmalı.');
    return;
  }
  hata('#kayit-hata', '');
  let sonuc;
  try {
    sonuc = await mesgul(bul('#kayit-dugme'), 'Kayıt yapılıyor…', () => kayitOl({ eposta: eposta.value.trim(), sifre: sifre.value, ad: ad.value.trim().slice(0, 60) }));
  } catch (e) {
    hata('#kayit-hata', hataSozu(e));
    return;
  }
  bul('#kayit-form').reset();
  girisYeni = true;
  if (sonuc.oturum) await hesabiAc();
  else goster('onay');
});

bul('#ad-form').addEventListener('submit', async (o) => {
  o.preventDefault();
  const ad = bul('#ad');
  bul('#ad-durum').textContent = '';
  if (isaretle(ad, ad.value.trim() === '')) {
    hata('#ad-hata', 'Adını yaz.');
    return;
  }
  hata('#ad-hata', '');
  try {
    const p = await mesgul(bul('#ad-kaydet'), 'Kaydediliyor…', () => adDegistir(ad.value.trim().slice(0, 60)));
    const yeni = (p.ad || '').trim();
    ad.value = yeni;
    bul('#merhaba').textContent = yeni ? 'Merhaba, ' + yeni : 'Merhaba';
    bul('#bas-harf').textContent = yeni.charAt(0).toLocaleUpperCase('tr');
    bul('#ad-durum').textContent = 'Kaydedildi';
  } catch (e) {
    if (e.kod === 'oturum-yok') {
      goster('giris');
      return;
    }
    hata('#ad-hata', hataSozu(e));
  }
});

async function cik() {
  await cikisYap();
  goster('giris');
}
bul('#cikis').addEventListener('click', cik);
bul('#hata-cikis').addEventListener('click', cik);
bul('#yeniden').addEventListener('click', hesabiAc);
for (const d of hepsi('[data-git]')) {
  d.addEventListener('click', () => {
    hata('#giris-hata', '');
    hata('#kayit-hata', '');
    goster(d.dataset.git);
  });
}

// ------------------------------------------------------------------ açılış

if (!ayarli()) {
  goster('ayarsiz');
} else {
  const kayitIstendi = location.hash === '#kayit';
  const donus = await adrestenOturum(); // e-posta onayı bağlantısından dönüş
  if (girisli()) {
    hesabiAc();
  } else {
    goster(kayitIstendi ? 'kayit' : 'giris');
    if (donus === 'hata') hata('#giris-hata', 'Onay bağlantısı geçersiz ya da süresi dolmuş. Giriş yapmayı dene.');
  }
}
