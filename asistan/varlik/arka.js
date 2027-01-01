// Hesap işlemleri: Supabase'in düz REST uçlarıyla konuşur (ek kitaplık yok).
import { AYAR } from './ayar.js?v=1';

const OTURUM_YERI = 'asistan.oturum';

export class ArkaHata extends Error {
  /** kod: ayarsiz | ag | bilgi-yanlis | kayitli | sifre-zayif | eposta-gecersiz | onay-bekliyor | posta-gitmez | engelli | kayit-kapali | cok-istek | oturum-yok | yetki-yok | sunucu */
  constructor(kod, ileti) {
    super(ileti || kod);
    this.kod = kod;
  }
}

/** Arka hizmetin adresi ve anahtarı girilmiş mi? (Aynı kökten adres yalnız yerel denemelerde kullanılır.) */
export const ayarli = () => AYAR.anahtar !== '' && (/^https:\/\/[a-z0-9.-]+$/i.test(AYAR.url) || AYAR.url.startsWith(location.origin + '/'));

// ------------------------------------------------------------------ oturum (tarayıcıda saklanır; şifre hiç saklanmaz)

function oku() {
  try {
    const o = JSON.parse(localStorage.getItem(OTURUM_YERI) || 'null');
    if (o && typeof o.erisim === 'string' && typeof o.yenileme === 'string' && typeof o.bitis === 'number' && o.kullanici && typeof o.kullanici.id === 'string') return o;
  } catch {
    /* bozuk kayıt: oturum yok sayılır */
  }
  return null;
}

function yaz(o) {
  try {
    if (o) localStorage.setItem(OTURUM_YERI, JSON.stringify(o));
    else localStorage.removeItem(OTURUM_YERI);
  } catch {
    /* saklanamazsa oturum yalnız bu sayfa açıkken sürer */
  }
  bellek = o;
}

let bellek = oku();

function oturumdan(y) {
  return {
    erisim: y.access_token,
    yenileme: y.refresh_token,
    bitis: Date.now() + (Number(y.expires_in) || 3600) * 1000,
    kullanici: { id: y.user.id, eposta: y.user.email || '' },
  };
}

// ------------------------------------------------------------------ istek

const HATA_KODLARI = {
  invalid_credentials: 'bilgi-yanlis',
  invalid_grant: 'bilgi-yanlis',
  user_already_exists: 'kayitli',
  email_exists: 'kayitli',
  weak_password: 'sifre-zayif',
  email_address_invalid: 'eposta-gecersiz',
  validation_failed: 'eposta-gecersiz',
  email_not_confirmed: 'onay-bekliyor',
  user_banned: 'engelli',
  signup_disabled: 'kayit-kapali',
  over_request_rate_limit: 'cok-istek',
  over_email_send_rate_limit: 'cok-istek',
  email_address_not_authorized: 'posta-gitmez',
  refresh_token_not_found: 'oturum-yok',
  refresh_token_already_used: 'oturum-yok',
  session_not_found: 'oturum-yok',
  session_expired: 'oturum-yok',
  bad_jwt: 'oturum-yok',
  no_authorization: 'oturum-yok',
  user_not_found: 'oturum-yok',
};

async function istek(yol, { yontem = 'GET', govde, jeton, basliklar = {} } = {}) {
  if (!ayarli()) throw new ArkaHata('ayarsiz');
  let y;
  try {
    y = await fetch(AYAR.url + yol, {
      method: yontem,
      headers: {
        apikey: AYAR.anahtar,
        ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}),
        ...(govde !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...basliklar,
      },
      body: govde !== undefined ? JSON.stringify(govde) : undefined,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    throw new ArkaHata('ag');
  }
  let veri = null;
  const metin = await y.text();
  if (metin) {
    try {
      veri = JSON.parse(metin);
    } catch {
      veri = null;
    }
  }
  if (y.ok) return veri;
  const ham = (veri && (veri.error_code || veri.code || veri.error)) || '';
  let kod = HATA_KODLARI[ham];
  if (!kod) {
    if (y.status === 429) kod = 'cok-istek';
    else if (y.status === 401) kod = 'oturum-yok';
    else if (y.status === 403) kod = 'yetki-yok';
    else if (y.status === 422 && /password/i.test((veri && (veri.msg || veri.message)) || '')) kod = 'sifre-zayif';
    else if (y.status === 400 && /already registered/i.test((veri && (veri.msg || veri.message || veri.error_description)) || '')) kod = 'kayitli';
    else kod = 'sunucu';
  }
  throw new ArkaHata(kod, String(ham || y.status));
}

/** Süresi dolmak üzereyse yenilenmiş, geçerli bir erişim jetonu verir; oturum yoksa hata atar. */
let yenileme = null;
async function jeton() {
  if (!bellek) throw new ArkaHata('oturum-yok');
  if (bellek.bitis - Date.now() > 60_000) return bellek.erisim;
  if (!yenileme) {
    const eski = bellek.yenileme;
    yenileme = istek('/auth/v1/token?grant_type=refresh_token', { yontem: 'POST', govde: { refresh_token: eski } })
      .then((y) => {
        yaz(oturumdan(y));
      })
      .catch((e) => {
        // Geçici sorunlarda (ağ, yoğunluk, sunucu) oturum durur, sonra yeniden denenir; yenileme reddedildiyse oturum bitmiştir
        if (e.kod === 'ag' || e.kod === 'cok-istek' || e.kod === 'sunucu') throw e;
        yaz(null);
        throw new ArkaHata('oturum-yok');
      })
      .finally(() => {
        yenileme = null;
      });
  }
  await yenileme;
  if (!bellek) throw new ArkaHata('oturum-yok');
  return bellek.erisim;
}

// ------------------------------------------------------------------ dışa açılanlar

export const girisli = () => !!bellek;
export const kullanici = () => (bellek ? { ...bellek.kullanici } : null);

/**
 * E-posta onayı bağlantısından dönüldüyse adresteki jetonlarla oturumu açar ve jetonları adres çubuğundan siler.
 * Dönen: 'acildi' | 'hata' | null (adreste bir şey yoksa).
 */
export async function adrestenOturum() {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (!h.has('access_token') && !h.has('error') && !h.has('error_code')) return null;
  history.replaceState(history.state, '', location.pathname + location.search);
  const erisim = h.get('access_token'), yenile = h.get('refresh_token');
  if (!erisim || !yenile) return 'hata';
  try {
    const k = await istek('/auth/v1/user', { jeton: erisim });
    if (!k || typeof k.id !== 'string') return 'hata';
    yaz({ erisim, yenileme: yenile, bitis: Date.now() + (Number(h.get('expires_in')) || 3600) * 1000, kullanici: { id: k.id, eposta: k.email || '' } });
    return 'acildi';
  } catch {
    return 'hata';
  }
}

/** Kayıt olur. Dönen: { oturum: true } ya da e-posta onayı bekleniyorsa { oturum: false }. */
export async function kayitOl({ eposta, sifre, ad }) {
  const y = await istek('/auth/v1/signup', { yontem: 'POST', govde: { email: eposta, password: sifre, data: { ad } } });
  if (y && y.access_token && y.user) {
    yaz(oturumdan(y));
    return { oturum: true };
  }
  return { oturum: false };
}

export async function girisYap({ eposta, sifre }) {
  const y = await istek('/auth/v1/token?grant_type=password', { yontem: 'POST', govde: { email: eposta, password: sifre } });
  if (!y || !y.access_token || !y.user) throw new ArkaHata('sunucu');
  yaz(oturumdan(y));
}

export async function cikisYap() {
  const o = bellek;
  yaz(null);
  if (!o) return;
  try {
    await istek('/auth/v1/logout?scope=local', { yontem: 'POST', jeton: o.erisim });
  } catch {
    /* sunucuya ulaşılamasa da bu tarayıcıdaki oturum silindi */
  }
}

/** Giriş yapmış kullanıcının profili: { id, ad, rol, durum, olusturma }. */
export async function profilim() {
  const j = await jeton();
  const satirlar = await istek('/rest/v1/profiller?select=id,ad,rol,durum,olusturma&id=eq.' + encodeURIComponent(bellek.kullanici.id), { jeton: j });
  if (!Array.isArray(satirlar) || satirlar.length !== 1) throw new ArkaHata('sunucu', 'profil bulunamadı');
  return satirlar[0];
}

export async function adDegistir(ad) {
  const j = await jeton();
  const satirlar = await istek('/rest/v1/profiller?id=eq.' + encodeURIComponent(bellek.kullanici.id), {
    yontem: 'PATCH',
    jeton: j,
    govde: { ad },
    basliklar: { Prefer: 'return=representation' },
  });
  if (!Array.isArray(satirlar) || satirlar.length !== 1) throw new ArkaHata('sunucu', 'ad kaydedilemedi');
  return satirlar[0];
}
