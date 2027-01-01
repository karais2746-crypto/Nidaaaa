// Depo: telefondan arabaya dosya. Bu dosyada sayfa yoktur (tarayıcıda da Node'da da çalışır); ekran işi yukle.js'tedir.
//
// Arabadaki QR'ın içinde rastgele bir "gizli" durur (adresin # sonrasında; sunucuya hiç gitmez). Ondan iki şey türetilir:
//   kod     → sunucuya giden oturum kodu: o arabanın deposuna dosya yükleme hakkı
//   anahtar → AES-256-GCM şifre anahtarı: tarayıcıdan dışarı çıkmaz. Dosya burada şifrelenir, yalnız araba açabilir.
// Dosya 2 MiB'lik parçalar hâlinde yüklenir; her parça ayrı ayrı şifrelenir ve sırası/sayısı imzaya katılır.
import { AYAR } from './ayar.js?v=1';

export const PARCA = 2 * 1024 * 1024;
export const EN_BUYUK = 300 * 1024 * 1024;

export class DepoHata extends Error {
  /** kod: kod-bozuk | ag | sunucu | oturum-bitti | cok-buyuk | bos | cok-dosya | cihaz-dolu | depo-dolu | cok-istek | dosya-yok | eksik | yetki-yok | iptal | gecersiz */
  constructor(kod, ileti) {
    super(ileti || kod);
    this.kod = kod;
  }
}

const BILINEN = new Set(['oturum-bitti', 'cok-buyuk', 'cok-dosya', 'cihaz-dolu', 'depo-dolu', 'cok-istek', 'dosya-yok', 'eksik', 'gecersiz']);
const yazi = new TextEncoder();
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

export const onaltilik = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

export function b64url(b) {
  const v = new Uint8Array(b);
  let s = '';
  for (let i = 0; i < v.length; i += 0x8000) s += String.fromCharCode.apply(null, v.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlCoz(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]*$/.test(s)) throw new DepoHata('kod-bozuk');
  const d = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(d, (c) => c.charCodeAt(0));
}

function birlestir(a, b) {
  const v = new Uint8Array(a.length + b.length);
  v.set(a, 0);
  v.set(b, a.length);
  return v;
}

/** QR'daki gizliden (base64url, 32 bayt) oturum kodunu ve şifre anahtarını türetir. */
export async function anahtarlar(gizli) {
  let g;
  try {
    g = b64urlCoz(gizli);
  } catch {
    throw new DepoHata('kod-bozuk');
  }
  if (g.length !== 32) throw new DepoHata('kod-bozuk');
  const ozet = async (on) => new Uint8Array(await crypto.subtle.digest('SHA-256', birlestir(yazi.encode(on), g)));
  const kod = onaltilik(await ozet('asistan-depo-kod:'));
  const anahtar = await crypto.subtle.importKey('raw', await ozet('asistan-depo-anahtar:'), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { kod, anahtar };
}

/** Parçanın tek kullanımlık sayısı: dosyaya özel 8 baytlık tuz + parça numarası. Dosya adı için numara FFFFFFFF'tir. */
export function sayi(tuz, no) {
  const v = new Uint8Array(12);
  v.set(tuz, 0);
  new DataView(v.buffer).setUint32(8, no >>> 0);
  return v;
}

export const AD_NO = 0xffffffff;

/** Dosya adını, şifreli hâli sunucunun sınırına sığacak biçimde kısaltır (uzantı korunur). */
export function adKisalt(ad) {
  let a = String(ad || 'dosya').replace(/[\u0000-\u001f/\\]/g, ' ').trim() || 'dosya';
  if (yazi.encode(a).length <= 480) return a;
  const nokta = a.lastIndexOf('.');
  const uzanti = nokta > 0 && a.length - nokta <= 12 ? a.slice(nokta) : '';
  let govde = Array.from(uzanti ? a.slice(0, nokta) : a);
  while (yazi.encode(govde.join('') + uzanti).length > 480) govde.pop();
  return govde.join('') + uzanti;
}

export async function sifrele(anahtar, tuz, no, ek, duz) {
  return new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: sayi(tuz, no), additionalData: yazi.encode(ek) }, anahtar, duz));
}

export async function sifreCoz(anahtar, tuz, no, ek, sifreli) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sayi(tuz, no), additionalData: yazi.encode(ek) }, anahtar, sifreli));
}

export const parcaEki = (dosyaId, no, parca) => `${dosyaId}:${no}:${parca}`;

// ------------------------------------------------------------------ sunucu

/** Veri tabanındaki işlevi çağırır. */
export async function cagir(ad, govde, ayar = AYAR) {
  let y;
  try {
    y = await fetch(`${ayar.url}/rest/v1/rpc/${ad}`, {
      method: 'POST',
      headers: { apikey: ayar.anahtar, 'Content-Type': 'application/json' },
      body: JSON.stringify(govde),
      cache: 'no-store',
    });
  } catch {
    throw new DepoHata('ag');
  }
  let j = null;
  try {
    j = await y.json();
  } catch {
    /* gövdesiz yanıt */
  }
  if (!y.ok) {
    const m = j && typeof j.message === 'string' ? j.message : '';
    throw new DepoHata(BILINEN.has(m) ? m : y.status === 429 ? 'cok-istek' : 'sunucu', m);
  }
  return j;
}

export const oturumBak = (kod, ayar = AYAR) => cagir('depo_oturum_bak', { p_kod: kod }, ayar);

/** Depo isteğinin yanıtındaki hata kodu: Supabase bazen HTTP durumunu 400 yapıp asıl kodu gövdeye yazar. */
function depoKodu(durum, govde) {
  let j = null;
  try {
    j = typeof govde === 'string' ? JSON.parse(govde) : govde;
  } catch {
    /* gövde JSON değil */
  }
  const ic = j && (Number(j.statusCode) || (j.error === 'Duplicate' ? 409 : 0));
  return ic || durum;
}

/** Varsayılan gönderici (fetch): tarayıcıda yukle.js, ilerleme gösterebilmek için XMLHttpRequest'li olanı verir. */
export async function fetchGonder(adres, basliklar, govde) {
  const y = await fetch(adres, { method: 'POST', headers: basliklar, body: govde });
  return { durum: y.status, govde: await y.text() };
}

async function parcaGonder(ayar, gonder, yol, no, govde, ilerleme, iptal) {
  const basliklar = { apikey: ayar.anahtar, 'Content-Type': 'application/octet-stream', 'x-upsert': 'false' };
  for (let deneme = 0; ; deneme++) {
    if (iptal && iptal()) throw new DepoHata('iptal');
    let y = null;
    try {
      y = await gonder(`${ayar.url}/storage/v1/object/depo/${yol}/${no}`, basliklar, govde, ilerleme, iptal);
    } catch (e) {
      if (e instanceof DepoHata) throw e;
    }
    const kod = y ? depoKodu(y.durum, y.govde) : 0;
    if (y && y.durum >= 200 && y.durum < 300 && kod < 300) return;
    if (kod === 409) return; // önceki denemede gitmiş, yanıtı gelmemiş
    if (kod === 403 || kod === 401) throw new DepoHata('yetki-yok');
    if (kod === 413 || kod === 415) throw new DepoHata('sunucu');
    if (deneme >= 5) throw new DepoHata(y ? 'sunucu' : 'ag');
    await bekle(Math.min(8000, 700 * 2 ** deneme));
  }
}

/**
 * Bir dosyayı şifreleyip depoya yükler. dosya: File/Blob benzeri ({name, size, slice}).
 * secenek: { ilerleme({asama, giden, boy, id}), iptal() → true ise durur, gonder, ayar }
 */
export async function dosyaYukle(oturum, dosya, secenek = {}) {
  const ayar = secenek.ayar || AYAR;
  const gonder = secenek.gonder || fetchGonder;
  const haber = secenek.ilerleme || (() => {});
  const iptal = secenek.iptal || (() => false);
  const boy = dosya.size;
  if (!(boy >= 1)) throw new DepoHata('bos');
  if (boy > EN_BUYUK) throw new DepoHata('cok-buyuk');
  const parca = Math.ceil(boy / PARCA);
  const tuz = crypto.getRandomValues(new Uint8Array(8));
  const ad = b64url(await sifrele(oturum.anahtar, tuz, AD_NO, 'ad', yazi.encode(adKisalt(dosya.name))));
  const { id, yol } = await cagir('depo_dosya_baslat', { p_kod: oturum.kod, p_ad: ad, p_tuz: onaltilik(tuz), p_boy: boy, p_parca: parca }, ayar);
  haber({ asama: 'yukleniyor', giden: 0, boy, id, yol, parca });
  try {
    for (let no = 0; no < parca; no++) {
      if (iptal()) throw new DepoHata('iptal');
      const bas = no * PARCA;
      const duz = new Uint8Array(await dosya.slice(bas, Math.min(boy, bas + PARCA)).arrayBuffer());
      const sifreli = await sifrele(oturum.anahtar, tuz, no, parcaEki(id, no, parca), duz);
      await parcaGonder(ayar, gonder, yol, no, sifreli, (oran) => haber({ asama: 'yukleniyor', giden: bas + Math.round(duz.length * oran), boy, id, yol, parca }), iptal);
      haber({ asama: 'yukleniyor', giden: bas + duz.length, boy, id, yol, parca });
    }
    await cagir('depo_dosya_bitir', { p_kod: oturum.kod, p_dosya: id }, ayar);
  } catch (e) {
    // Yarım kalan dosya sunucuda beklemesin (araba da görmesin); olmazsa 3 saat sonra kendiliğinden silinir
    try {
      await vazgec(oturum, { id, yol, parca }, ayar);
    } catch {
      /* elden gelen bu */
    }
    throw e;
  }
  haber({ asama: 'yuklendi', giden: boy, boy, id, yol, parca });
  return { id, yol, parca, tuz: onaltilik(tuz) };
}

/** Dosyadan vazgeçer ve depoya gitmiş parçalarını siler. */
export async function vazgec(oturum, dosya, ayar = AYAR) {
  const oldu = await cagir('depo_dosya_vazgec', { p_kod: oturum.kod, p_dosya: dosya.id }, ayar);
  if (!oldu) return false;
  const adlar = Array.from({ length: dosya.parca }, (_, i) => `${dosya.yol}/${i}`);
  try {
    await fetch(`${ayar.url}/storage/v1/object/depo`, { method: 'DELETE', headers: { apikey: ayar.anahtar, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: adlar }) });
  } catch {
    /* kalan parçaları araba da siler */
  }
  return true;
}

/** Depodaki bir parçayı indirip çözer (araba da böyle yapar; sayfada yalnız deneme için kullanılır). */
export async function parcaIndir(oturum, dosya, no, ayar = AYAR) {
  let y;
  try {
    y = await fetch(`${ayar.url}/storage/v1/object/authenticated/depo/${dosya.yol}/${no}`, { headers: { apikey: ayar.anahtar }, cache: 'no-store' });
  } catch {
    throw new DepoHata('ag');
  }
  if (!y.ok) throw new DepoHata('dosya-yok');
  const tuz = Uint8Array.from(dosya.tuz.match(/../g), (x) => parseInt(x, 16));
  return sifreCoz(oturum.anahtar, tuz, no, parcaEki(dosya.id, no, dosya.parca), new Uint8Array(await y.arrayBuffer()));
}

/** Depodaki tek bir parçayı siler (araba, indirdikten sonra böyle siler). Silindiyse doğru döner. */
export async function parcaSil(dosya, no, ayar = AYAR) {
  try {
    const y = await fetch(`${ayar.url}/storage/v1/object/depo/${dosya.yol}/${no}`, { method: 'DELETE', headers: { apikey: ayar.anahtar } });
    return y.ok;
  } catch {
    return false;
  }
}

/** Bağlantıyı denemek için: 9 MB'lık (beş parça) rastgele içerikli dosya. */
export function denemeDosyasi(boy = 9 * 1024 * 1024) {
  const v = new Uint8Array(boy);
  for (let i = 0; i < boy; i += 65536) crypto.getRandomValues(v.subarray(i, Math.min(boy, i + 65536)));
  return { name: 'Asistan-deneme.bin', size: boy, slice: (a, b) => new Blob([v.subarray(a, b)]), veri: v };
}
