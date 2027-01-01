// Yönetici paneli · Kullanıcılar: listele, ara, durdur, sil.
import { ayarli, girisli, profilim, kullanicilar, kullaniciDurumu, kullaniciSil } from './arka.js?v=10';

const bul = (s) => document.querySelector(s);
const hepsi = (s) => [...document.querySelectorAll(s)];

const HATA_SOZU = {
  ag: 'Sunucuya ulaşılamadı. İnternetini kontrol et, sonra yeniden dene.',
  'cok-istek': 'Kısa sürede çok işlem yaptın. Biraz sonra yeniden dene.',
  'yetki-yok': 'Bunun için yetkin yok.',
  'kullanici-yok': 'Bu hesap artık yok. Sayfayı yenile.',
  'yonetici-korunur': 'Yönetici hesapları buradan değiştirilemez.',
  'foto-kaldi': 'Fotoğrafların hepsi silinemedi. Yeniden dene.',
};
const hataSozu = (e) => HATA_SOZU[e && e.kod] || 'Bir şey ters gitti. Biraz sonra yeniden dene.';

let hepsiListe = [];
let suz = 'hepsi';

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
const gun = (iso) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
/** Aramada büyük/küçük harf ve ı/i ayrımı aranmaz. */
const duz = (s) => (s || '').toLocaleLowerCase('tr').replaceAll('ı', 'i');
const adi = (k) => (k.ad || '').trim() || k.eposta;

function dugme(yazi, sinif, kim, is) {
  const d = el('button', 'dugme ikinci kucuk ' + sinif, yazi);
  d.type = 'button';
  d.setAttribute('aria-label', `${yazi}: ${adi(kim)}`);
  d.addEventListener('click', () => is(kim, d));
  return d;
}

function ciz() {
  const ara = duz(bul('#ara').value.trim());
  const gorunen = hepsiListe.filter((k) => (suz === 'hepsi' || k.durum === 'engelli') && (!ara || duz(k.ad).includes(ara) || duz(k.eposta).includes(ara)));
  bul('#liste').replaceChildren(
    ...gorunen.map((k) => {
      const li = el('li', 'kullanici');
      const kim = el('div', 'kim');
      const ad = el('span', 'ad');
      ad.append(el('span', '', adi(k)));
      if (k.rol === 'yonetici') ad.append(el('span', 'rol-rozet', 'Yönetici'));
      if (k.durum === 'engelli') ad.append(el('span', 'durdu-rozet', 'Durduruldu'));
      kim.append(ad, el('span', 'eposta', k.eposta));
      kim.append(el('span', 'bilgi', ['Kayıt ' + gun(k.olusturma), k.son_giris ? 'Son giriş ' + gun(k.son_giris) : '', k.konu_sayisi ? k.konu_sayisi + ' yazışma' : ''].filter(Boolean).join(' · ')));
      li.append(kim);
      if (k.rol !== 'yonetici') {
        const islem = el('div', 'islem');
        islem.append(k.durum === 'engelli' ? dugme('Yeniden aç', 'durdur', k, yenidenAc) : dugme('Durdur', 'durdur', k, durdur), dugme('Sil', 'sil', k, sil));
        li.append(islem);
      }
      return li;
    }),
  );
  bul('#bos').hidden = gorunen.length > 0;
  bul('#bos').textContent = ara ? 'Aramana uyan kullanıcı yok.' : 'Durdurulmuş hesap yok.';
  for (const d of hepsi('[data-suz]')) {
    d.setAttribute('aria-pressed', String(d.dataset.suz === suz));
    const n = d.dataset.suz === 'hepsi' ? hepsiListe.length : hepsiListe.filter((k) => k.durum === 'engelli').length;
    d.textContent = (d.dataset.suz === 'hepsi' ? 'Hepsi' : 'Durdurulan') + (n ? ` ${n}` : '');
  }
}

/** Oturum bittiyse giriş ekranına döner. */
function kapiyaMi(e) {
  if (e.kod !== 'oturum-yok') return false;
  if (bul('#onay').open) bul('#onay').close();
  goster('kapi');
  return true;
}

// ------------------------------------------------------------------ onay penceresi

let onayIsi = null;
let suruyor = false;
function sor({ baslik, yazi, tamam, suren, tehlikeli, is }) {
  bul('#onay-baslik').textContent = baslik;
  bul('#onay-yazi').textContent = yazi;
  const t = bul('#onay-tamam');
  t.textContent = tamam;
  t.classList.toggle('tehlike', tehlikeli);
  hata('#onay-hata', '');
  onayIsi = { tamam, suren, is };
  bul('#onay').showModal();
  bul('#onay-vazgec').focus();
}
bul('#onay-vazgec').addEventListener('click', () => bul('#onay').close());
bul('#onay').addEventListener('cancel', (o) => {
  if (suruyor) o.preventDefault(); // iş sürerken Esc ya da geri tuşu pencereyi kapatmasın
});
bul('#onay-tamam').addEventListener('click', async () => {
  const t = bul('#onay-tamam'), v = bul('#onay-vazgec'), { tamam, suren, is } = onayIsi;
  suruyor = t.disabled = v.disabled = true;
  t.textContent = suren;
  hata('#onay-hata', '');
  try {
    await is();
    bul('#onay').close();
  } catch (e) {
    if (!kapiyaMi(e)) hata('#onay-hata', hataSozu(e));
  } finally {
    suruyor = t.disabled = v.disabled = false;
    t.textContent = tamam;
  }
});

// ------------------------------------------------------------------ işlemler

function bitti(yazi) {
  hata('#liste-hata', '');
  bul('#liste-durum').textContent = yazi;
  ciz();
}

const durdur = (k) =>
  sor({
    baslik: `${adi(k)} durdurulsun mu?`,
    yazi: 'Destek hattına yazamaz, eski yazışmalarını da göremez. İstediğin zaman yeniden açarsın.',
    tamam: 'Durdur',
    suren: 'Durduruluyor…',
    tehlikeli: false,
    is: async () => {
      await kullaniciDurumu(k.id, 'engelli');
      k.durum = 'engelli';
      bitti(`${adi(k)} durduruldu.`);
    },
  });

async function yenidenAc(k, d) {
  d.disabled = true;
  try {
    await kullaniciDurumu(k.id, 'etkin');
    k.durum = 'etkin';
    bitti(`${adi(k)} yeniden açıldı.`);
  } catch (e) {
    d.disabled = false;
    bul('#liste-durum').textContent = '';
    if (!kapiyaMi(e)) hata('#liste-hata', hataSozu(e));
  }
}

const sil = (k) =>
  sor({
    baslik: `${adi(k)} silinsin mi?`,
    yazi: `${k.eposta} hesabı${k.konu_sayisi ? `, ${k.konu_sayisi} yazışması ve fotoğrafları` : ''} kalıcı silinir. Bu işlem geri alınamaz.`,
    tamam: 'Kalıcı sil',
    suren: 'Siliniyor…',
    tehlikeli: true,
    is: async () => {
      await kullaniciSil(k.id);
      hepsiListe = hepsiListe.filter((x) => x !== k);
      bitti(`${adi(k)} silindi.`);
    },
  });

bul('#ara').addEventListener('input', ciz);
for (const d of hepsi('[data-suz]')) {
  d.addEventListener('click', () => {
    suz = d.dataset.suz;
    bul('#liste-durum').textContent = '';
    ciz();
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
    hepsiListe = await kullanicilar();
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
