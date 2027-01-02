// Hesap işlemleri: Supabase'in düz REST uçlarıyla konuşur (ek kitaplık yok).
import { AYAR } from './ayar.js?v=1';

const OTURUM_YERI = 'asistan.oturum';

export class ArkaHata extends Error {
  /** kod: ayarsiz | ag | bilgi-yanlis | kayitli | sifre-zayif | eposta-gecersiz | onay-bekliyor | posta-gitmez | engelli | kayit-kapali | cok-istek | oturum-yok | yetki-yok | konu-yok | gecersiz | kullanici-yok | yonetici-korunur | foto-kaldi | kod-yanlis | kod-gerek | kod-kapali | eski-surum | dosya-yok | surum-yok | sunucu */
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

let saklanamadi = false;
function yaz(o) {
  saklanamadi = false;
  try {
    if (o) localStorage.setItem(OTURUM_YERI, JSON.stringify(o));
    else localStorage.removeItem(OTURUM_YERI);
  } catch {
    saklanamadi = true;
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
  mfa_verification_failed: 'kod-yanlis',
  mfa_verification_rejected: 'kod-yanlis',
  mfa_challenge_expired: 'kod-yanlis',
  insufficient_aal: 'kod-gerek',
  mfa_totp_enroll_not_enabled: 'kod-kapali',
  mfa_totp_verify_not_enabled: 'kod-kapali',
};

/** Veri tabanındaki işlevlerin kendi verdiği hatalar (raise exception '…'). */
const ISLEV_HATALARI = new Set(['engelli', 'cok-istek', 'yetki-yok', 'konu-yok', 'gecersiz', 'kullanici-yok', 'yonetici-korunur', 'foto-kaldi', 'kod-gerek', 'eski-surum', 'dosya-yok', 'surum-yok',
  'imza-baska', 'liste-dolu', 'yer-yok', 'uygulama-yok']);

async function istek(yol, { yontem = 'GET', govde, dosya, jeton, basliklar = {}, dosyaDon = false } = {}) {
  if (!ayarli()) throw new ArkaHata('ayarsiz');
  let y;
  try {
    y = await fetch(AYAR.url + yol, {
      method: yontem,
      headers: {
        apikey: AYAR.anahtar,
        ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}),
        ...(dosya ? { 'Content-Type': dosya.type } : govde !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...basliklar,
      },
      body: dosya || (govde !== undefined ? JSON.stringify(govde) : undefined),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    throw new ArkaHata('ag');
  }
  let veri = null, metin;
  try {
    if (y.ok && dosyaDon) return await y.blob();
    metin = await y.text();
  } catch {
    throw new ArkaHata('ag');
  }
  if (metin) {
    try {
      veri = JSON.parse(metin);
    } catch {
      veri = null;
    }
  }
  if (y.ok) return veri;
  const ham = (veri && (veri.error_code || veri.code || veri.error)) || '';
  let kod = ham === 'P0001' && ISLEV_HATALARI.has(veri.message) ? veri.message : HATA_KODLARI[ham];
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

/** Başka sekmede yenilenen ya da kapatılan oturumu bu sekmeye de alır (yenileme jetonu tek kullanımlıktır). */
function esitle() {
  try {
    localStorage.getItem(OTURUM_YERI);
  } catch {
    return; // depo kapalı: oturum yalnız bu sayfada
  }
  const o = oku();
  if (o || !saklanamadi) bellek = o;
}

/** Aynı anda açık sekmelerden yalnız biri yenilesin. */
const sirayla = (is) => (navigator.locks ? navigator.locks.request('asistan.oturum', is) : is());

/** Süresi dolmak üzereyse yenilenmiş, geçerli bir erişim jetonu verir; oturum yoksa hata atar. */
let yenileme = null;
async function jeton() {
  esitle();
  if (!bellek) throw new ArkaHata('oturum-yok');
  if (bellek.bitis - Date.now() > 60_000) return bellek.erisim;
  yenileme ||= sirayla(async () => {
    esitle();
    if (!bellek) throw new ArkaHata('oturum-yok');
    if (bellek.bitis - Date.now() > 60_000) return; // sıra beklerken başka sekme yenilemiş
    try {
      yaz(oturumdan(await istek('/auth/v1/token?grant_type=refresh_token', { yontem: 'POST', govde: { refresh_token: bellek.yenileme } })));
    } catch (e) {
      // Geçici sorunlarda (ağ, yoğunluk, sunucu) oturum durur, sonra yeniden denenir; yenileme reddedildiyse oturum bitmiştir
      if (e.kod === 'ag' || e.kod === 'cok-istek' || e.kod === 'sunucu') throw e;
      // Başka sekmenin az önce yenilediği oturum bu sekmeye biraz geç ulaşabilir: kısa bir süre beklenip yeniden bakılır
      const eski = bellek.yenileme;
      await new Promise((tamam) => setTimeout(tamam, 500));
      esitle();
      if (bellek && bellek.yenileme !== eski) return;
      yaz(null);
      throw new ArkaHata('oturum-yok');
    }
  }).finally(() => {
    yenileme = null;
  });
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

/**
 * Şifreyle giriş. Kod uygulaması kurulu hesapta oturum hemen açılmaz: { kodGerek: { id, jeton } } döner,
 * oturum kodDogrula ile açılır. Öbürlerinde {} döner.
 */
export async function girisYap({ eposta, sifre }) {
  const y = await istek('/auth/v1/token?grant_type=password', { yontem: 'POST', govde: { email: eposta, password: sifre } });
  if (!y || !y.access_token || !y.user) throw new ArkaHata('sunucu');
  const etmen = (y.user.factors || []).find((f) => f.factor_type === 'totp' && f.status === 'verified');
  if (etmen) return { kodGerek: { id: etmen.id, jeton: y.access_token } };
  yaz(oturumdan(y));
  return {};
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
  if (Array.isArray(satirlar) && satirlar.length === 0) {
    yaz(null); // hesap silinmiş: bu tarayıcıdaki oturum da biter
    throw new ArkaHata('oturum-yok');
  }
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

// ------------------------------------------------------------------ destek hattı

const islev = async (ad, govde) => istek('/rest/v1/rpc/' + ad, { yontem: 'POST', govde, jeton: await jeton() });
const liste = (v) => {
  if (!Array.isArray(v)) throw new ArkaHata('sunucu');
  return v;
};

/** Kullanıcının kendi konuları, en yenisi önce. */
export async function konularim() {
  const j = await jeton();
  return liste(await istek('/rest/v1/destek_konular?select=id,baslik,durum,ozet,son_yazan_yonetici,okunmamis:kullanici_okunmamis,son_mesaj&kullanici=eq.' + encodeURIComponent(bellek.kullanici.id) + '&order=son_mesaj.desc&limit=100', { jeton: j }));
}

/** Yöneticinin gelen kutusu: bütün konular, yazanın adı ve e-postasıyla. */
export const gelenler = async () => liste(await islev('destek_gelenler', {}));

/** Konunun mesajları; `sonra` verilirse yalnız o numaradan sonrakiler. */
export async function mesajlar(konu, sonra = 0) {
  return liste(await istek(`/rest/v1/destek_mesajlar?select=id,yonetici,metin,foto,zaman&konu=eq.${encodeURIComponent(konu)}&id=gt.${Number(sonra)}&order=id.asc&limit=1000`, { jeton: await jeton() }));
}

export const konuAc = ({ baslik, metin, foto, istemci }) => islev('destek_konu_ac', { p_baslik: baslik, p_metin: metin, p_foto: foto, p_istemci: istemci });
export const mesajYaz = ({ konu, metin, foto, istemci, yonetici }) => islev('destek_yaz', { p_konu: konu, p_metin: metin, p_foto: foto, p_istemci: istemci, p_yonetici: yonetici });
export const okudum = (konu, son, yonetici) => islev('destek_okudum', { p_konu: konu, p_son: son, p_yonetici: yonetici });
export const konuDurumu = (konu, durum) => islev('destek_durum', { p_konu: konu, p_durum: durum });

/** Okunmamış konu sayısı (yöneticide gelen kutusunun, kullanıcıda kendi konularının). */
export async function okunmamislar(yonetici) {
  const j = await jeton();
  const suz = yonetici ? 'yonetici_okunmamis=is.true' : 'kullanici_okunmamis=is.true&kullanici=eq.' + encodeURIComponent(bellek.kullanici.id);
  return liste(await istek('/rest/v1/destek_konular?select=id&limit=300&' + suz, { jeton: j })).length;
}

/** Fotoğrafı kapalı depoya yükler, dosyanın yolunu verir. */
export async function fotoYukle(jpeg) {
  const j = await jeton();
  const yol = bellek.kullanici.id + '/' + crypto.randomUUID() + '.jpg';
  await istek('/storage/v1/object/destek/' + yol, { yontem: 'POST', dosya: jpeg, jeton: j });
  return yol;
}
export const fotoAl = async (yol) => istek('/storage/v1/object/authenticated/destek/' + yol, { jeton: await jeton(), dosyaDon: true });

// ------------------------------------------------------------------ yönetici: kullanıcılar

export const kullanicilar = async () => liste(await islev('kullanici_listesi', {}));
export const kullaniciDurumu = (id, durum) => islev('kullanici_durum', { p_id: id, p_durum: durum });

/** Hesabı kalıcı siler: önce fotoğrafları depodan, sonra hesabı ve yazışmaları. Yarıda kalırsa yeniden çağrılabilir. */
export async function kullaniciSil(id) {
  const fotolar = liste(await islev('kullanici_fotolari', { p_id: id }));
  for (let i = 0; i < fotolar.length; i += 100) {
    await istek('/storage/v1/object/destek', { yontem: 'DELETE', govde: { prefixes: fotolar.slice(i, i + 100) }, jeton: await jeton() });
  }
  await islev('kullanici_sil', { p_id: id });
}

// ------------------------------------------------------------------ 6 haneli kod (telefondaki kod uygulaması)

async function etmenler() {
  const k = await istek('/auth/v1/user', { jeton: await jeton() });
  return ((k && k.factors) || []).filter((f) => f.factor_type === 'totp');
}

/** Kurulmuş kod uygulamasının kimliği; kurulmamışsa null. */
export const kodKimligi = async () => (await etmenler()).find((f) => f.status === 'verified')?.id || null;

/** Kurulumu başlatır: { id, kare (SVG), anahtar, adres (otpauth://) }. Kod doğrulanana dek geçerli olmaz. */
export async function kodKur() {
  for (const f of await etmenler()) {
    if (f.status !== 'verified') await istek('/auth/v1/factors/' + encodeURIComponent(f.id), { yontem: 'DELETE', jeton: await jeton() }); // yarım kalmış kurulum
  }
  const y = await istek('/auth/v1/factors', { yontem: 'POST', govde: { factor_type: 'totp', friendly_name: 'Asistan', issuer: 'Asistan' }, jeton: await jeton() });
  if (!y || !y.id || !y.totp) throw new ArkaHata('sunucu');
  return { id: y.id, kare: y.totp.qr_code || '', anahtar: y.totp.secret || '', adres: y.totp.uri || '' };
}

/** Kodu doğrular; oturum, kodla doğrulanmış oturuma yükselir. */
export async function kodDogrula(id, kod, girisJetonu) {
  const yol = '/auth/v1/factors/' + encodeURIComponent(id);
  const c = await istek(yol + '/challenge', { yontem: 'POST', govde: {}, jeton: girisJetonu || (await jeton()) });
  const y = await istek(yol + '/verify', { yontem: 'POST', govde: { challenge_id: c.id, code: kod }, jeton: girisJetonu || (await jeton()) });
  if (!y || !y.access_token || !y.user) throw new ArkaHata('sunucu');
  yaz(oturumdan(y));
}

// ------------------------------------------------------------------ sürümler

const SURUM_ALANLARI = 'kod,ad,boy,sha256,notlar,durum,olusturma';
/** Yayındaki en yeni sürüm (giriş gerekmez); yoksa null. */
export const yayindakiSurum = async () => liste(await istek(`/rest/v1/surumler?select=${SURUM_ALANLARI}&durum=eq.yayinda&order=kod.desc&limit=1`))[0] || null;
/** Yöneticiye bütün sürümler, en yenisi önce. */
export const surumler = async () => liste(await istek(`/rest/v1/surumler?select=${SURUM_ALANLARI}&order=kod.desc&limit=100`, { jeton: await jeton() }));
export const surumDosyasi = (kod, sha256) => `${AYAR.url}/storage/v1/object/public/surumler/${kod}/${sha256}.apk`;
export const surumYayinla = ({ kod, ad, boy, sha256, notlar }) => islev('surum_yayinla', { p_kod: kod, p_ad: ad, p_boy: boy, p_sha256: sha256, p_notlar: notlar });
export const surumDurumu = (kod, durum) => islev('surum_durum', { p_kod: kod, p_durum: durum });

// ---- İzin ve Yetkiler: depodan kurulan uygulamalara verilecek izinlerin seçimi (okuması herkese açık, yazması yöneticiye)
/** Dönen: { secili: [kimlik…], degisti } ya da hiç kaydedilmediyse null. */
export const izinSecimi = async () => liste(await istek('/rest/v1/izin_secimi?select=secili,degisti&limit=1'))[0] || null;
export const izinSecimiYaz = (secili) => islev('izin_secimi_yaz', { p_secili: secili });

// ---- Kalıcı uygulamalar: Asistan kurulan her arabada Uygulama Depo'da hazır çıkan uygulamalar (okuması herkese açık, yazması kodla doğrulanmış yöneticiye)
const KALICI_ALANLARI = 'paket,ad,aciklama,surum_kodu,surum_adi,boy,sha256,imza,parca,yol,sira,eklendi,degisti';
export const KALICI_PARCA = 2 * 1024 * 1024;
/** Liste, sırasıyla (giriş gerekmez). */
export const kaliciUygulamalar = async () => liste(await istek(`/rest/v1/kalici_uygulamalar?select=${KALICI_ALANLARI}&order=sira.asc,eklendi.asc&limit=100`));
/** Bir uygulama dosyasının depodaki klasörü: sunucudaki işlev de aynı adı kurar. */
export const kaliciYol = (paket, surumKodu, sha256) => `${paket}/${surumKodu}-${sha256.slice(0, 16)}`;
/** Depo hizmetine giriş yapanın adına istek: hizmet asıl durumu gövdede "statusCode" ile söyler. Dönen: { tamam, durum, hata }. */
async function depoIstegi(yontem, yol, { dosya, govde } = {}) {
  const j = await jeton();
  let y;
  try {
    y = await fetch(AYAR.url + '/storage/v1/object/' + yol, {
      method: yontem,
      headers: { apikey: AYAR.anahtar, Authorization: 'Bearer ' + j, 'Content-Type': dosya ? 'application/octet-stream' : 'application/json' },
      body: dosya || JSON.stringify(govde),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    throw new ArkaHata('ag');
  }
  let v = {};
  try {
    v = (await y.json()) || {};
  } catch {
    /* gövdesiz yanıt */
  }
  return { tamam: y.ok, durum: String(v.statusCode || y.status), hata: String(v.error || '') };
}
/** Dosyanın bir parçasını yükler (Blob). Aynı parça daha önce yüklendiyse yeniden yüklemez. */
export async function kaliciParcaYukle(yol, no, parca) {
  const s = await depoIstegi('POST', `kalici/${yol}/${no}`, { dosya: parca });
  if (s.tamam || s.durum === '409' || s.hata === 'Duplicate') return;
  if (s.durum === '401') throw new ArkaHata('oturum-yok');
  if (s.durum === '403') throw new ArkaHata('kod-gerek'); // yükleme kuralı: kodun süresi geçmiş
  if (s.durum === '429') throw new ArkaHata('cok-istek');
  throw new ArkaHata('sunucu', s.durum);
}
export const kaliciYayinla = (u) => islev('kalici_yayinla', { p_paket: u.paket, p_ad: u.ad, p_aciklama: u.aciklama || '', p_surum_kodu: u.surumKodu, p_surum_adi: u.surum || '', p_boy: u.boy, p_sha256: u.sha256, p_imza: u.imza || '', p_parca: u.parca });
export const kaliciDuzenle = (paket, ad, aciklama) => islev('kalici_duzenle', { p_paket: paket, p_ad: ad, p_aciklama: aciklama || '' });
export const kaliciKaldir = (paket) => islev('kalici_kaldir', { p_paket: paket });
/** Depoda kalmış, listedeki hiçbir uygulamaya ait olmayan eski parçaların adları. */
export const kaliciCop = async () => liste(await islev('kalici_cop', {})).filter((x) => typeof x === 'string');
/** Parçaları depodan siler (listedeki bir uygulamanın parçasına sunucu izin vermez). Silinemeyen sessizce kalır; sonraki temizlikte yeniden denenir. */
export async function kaliciParcaSil(adlar) {
  for (let i = 0; i < adlar.length; i += 100) {
    await depoIstegi('DELETE', 'kalici', { govde: { prefixes: adlar.slice(i, i + 100) } }).catch(() => {});
  }
}

/** Kurulum dosyasını yükler. ilerleme(oran). Aynı dosya daha önce yüklendiyse yeniden yüklemez. */
export async function surumYukle(kod, sha256, dosya, ilerleme) {
  const j = await jeton();
  await new Promise((tamam, olmadi) => {
    const x = new XMLHttpRequest();
    x.open('POST', `${AYAR.url}/storage/v1/object/surumler/${kod}/${sha256}.apk`);
    x.setRequestHeader('apikey', AYAR.anahtar);
    x.setRequestHeader('Authorization', 'Bearer ' + j);
    x.setRequestHeader('Content-Type', 'application/vnd.android.package-archive');
    x.upload.onprogress = (o) => ilerleme(o.total ? o.loaded / o.total : 0);
    x.onerror = () => olmadi(new ArkaHata('ag'));
    x.onload = () => {
      let y = {};
      try {
        y = JSON.parse(x.responseText) || {};
      } catch {
        /* gövdesiz yanıt */
      }
      const durum = String(y.statusCode || x.status);
      if (x.status < 300 || durum === '409' || y.error === 'Duplicate') tamam();
      else if (durum === '401') olmadi(new ArkaHata('oturum-yok'));
      else if (durum === '403') olmadi(new ArkaHata('kod-gerek'));
      else if (durum === '429') olmadi(new ArkaHata('cok-istek'));
      else olmadi(new ArkaHata('sunucu', durum));
    };
    x.send(dosya);
  });
}
