// Kurulum dosyasını (APK) tarayıcıda okur: sürümü, istediği izinleri ve imzalayanı. Asistan'a ait olmayan dosyayı reddeder.
// İmzanın matematiğini kurulum sırasında Android denetler; burada imzalayanın Asistan olduğu denetlenir. İkisi birlikte sahte dosyayı durdurur.

export const PAKET = 'com.asistan.kokpit';
/** Asistan'ın imza sertifikasının SHA-256 özeti. Gizli değildir, her APK'nın içinde yazar. */
const IMZA = '33da07992a5b8e085c5c976124ab89673e21076fd49f3f5593d7280c2652015d';

/** kod: bozuk | imza-yok | imza-baska | paket-baska */
export class ApkHata extends Error {
  constructor(kod, ileti) {
    super(ileti);
    this.name = 'ApkHata';
    this.kod = kod;
  }
}
const bozuk = (n) => new ApkHata('bozuk', n);

const gor = (v) => new DataView(v.buffer, v.byteOffset, v.byteLength);
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** Zip'in sonundaki özet kaydı: içindekiler listesinin yeri. */
function zipSonu(v) {
  const g = gor(v);
  for (let i = v.length - 22; i >= 0 && i >= v.length - 65557; i--) {
    if (g.getUint32(i, true) === 0x06054b50 && g.getUint16(i + 20, true) === v.length - i - 22) {
      return { sayi: g.getUint16(i + 10, true), liste: g.getUint32(i + 16, true) };
    }
  }
  throw bozuk('zip sonu bulunamadı');
}

async function zipDosyasi(v, son, ad) {
  const g = gor(v), yazi = new TextDecoder();
  let bulunan = null;
  for (let i = 0, y = son.liste; i < son.sayi; i++) {
    if (g.getUint32(y, true) !== 0x02014b50) throw bozuk('zip listesi bozuk');
    const adBoy = g.getUint16(y + 28, true);
    if (yazi.decode(v.subarray(y + 46, y + 46 + adBoy)) === ad) {
      if (bulunan !== null) throw bozuk(ad + ' iki kez var');
      bulunan = y;
    }
    y += 46 + adBoy + g.getUint16(y + 30, true) + g.getUint16(y + 32, true);
  }
  if (bulunan === null) throw bozuk(ad + ' yok');
  const yontem = g.getUint16(bulunan + 10, true), boy = g.getUint32(bulunan + 20, true), yer = g.getUint32(bulunan + 42, true);
  if (g.getUint32(yer, true) !== 0x04034b50) throw bozuk('zip girdisi bozuk');
  const bas = yer + 30 + g.getUint16(yer + 26, true) + g.getUint16(yer + 28, true);
  const veri = v.subarray(bas, bas + boy);
  if (yontem === 0) return veri;
  if (yontem !== 8) throw bozuk('bilinmeyen sıkıştırma');
  return new Uint8Array(await new Response(new Blob([veri]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
}

/** İmza bloğundaki bütün imzalayanların sertifika özetleri (v2, v3, v3.1; Android hangisini seçerse seçsin aynı kişi olmalı). */
async function imzalayanlar(v, liste) {
  const g = gor(v);
  const sihir = new TextDecoder().decode(v.subarray(liste - 16, liste));
  if (liste < 32 || sihir !== 'APK Sig Block 42') throw new ApkHata('imza-yok', 'imza bloğu yok');
  const boy = Number(g.getBigUint64(liste - 24, true));
  const bas = liste - boy - 8;
  if (bas < 0 || Number(g.getBigUint64(bas, true)) !== boy) throw bozuk('imza bloğu bozuk');
  const ozetler = [];
  // Uzunluğu başında yazan parçalar
  const parca = (y, son) => {
    const n = g.getUint32(y, true);
    if (y + 4 + n > son) throw bozuk('imza bloğu bozuk');
    return [y + 4, y + 4 + n];
  };
  for (let y = bas + 8; y < liste - 24; ) {
    const n = Number(g.getBigUint64(y, true)), son = y + 8 + n;
    if (n < 4 || son > liste - 24) throw bozuk('imza bloğu bozuk');
    const tur = g.getUint32(y + 8, true);
    if (tur === 0x7109871a || tur === 0xf05368c0 || tur === 0x1b93ad61) {
      const [ib, is] = parca(y + 12, son);
      let kisi = 0;
      for (let i = ib; i < is; kisi++) {
        const [kb, ks] = parca(i, is); // imzalayan
        const [vb, vs] = parca(kb, ks); // imzalanan veri
        const [, os] = parca(vb, vs); // özetler
        const [sb, ss] = parca(os, vs); // sertifikalar
        const [cb, cs] = parca(sb, ss); // ilk sertifika imzalayanınkidir
        ozetler.push(hex(await crypto.subtle.digest('SHA-256', v.subarray(cb, cs))));
        i = ks;
      }
      if (kisi !== 1) throw new ApkHata('imza-baska', 'tek imzalayan olmalı');
    }
    y = son;
  }
  if (!ozetler.length) throw new ApkHata('imza-yok', 'bilinen imza yok');
  return ozetler;
}

/** İkili AndroidManifest.xml'den gereken alanlar. */
function bildirgeOku(v) {
  const g = gor(v);
  if (g.getUint16(0, true) !== 0x0003) throw bozuk('bildirge okunamadı');
  let yazilar = [], kimlikler = [];
  const c = { paket: '', surumKodu: 0, surum: '', izinler: new Set() };
  let ilk = true;
  for (let y = g.getUint16(2, true); y + 8 <= v.length; ) {
    const tur = g.getUint16(y, true), baslik = g.getUint16(y + 2, true), boy = g.getUint32(y + 4, true);
    if (boy < 8 || y + boy > v.length) throw bozuk('bildirge bozuk');
    if (tur === 0x0001) {
      const n = g.getUint32(y + 8, true), utf8 = (g.getUint32(y + 16, true) & 0x100) !== 0, kok = y + g.getUint32(y + 20, true);
      yazilar = Array.from({ length: n }, (_, i) => {
        let p = kok + g.getUint32(y + baslik + i * 4, true);
        if (utf8) {
          p += v[p] & 0x80 ? 2 : 1; // harf sayısı
          let b = v[p++];
          if (b & 0x80) b = ((b & 0x7f) << 8) | v[p++];
          return new TextDecoder().decode(v.subarray(p, p + b));
        }
        const h = g.getUint16(p, true);
        return new TextDecoder('utf-16le').decode(v.subarray(p + 2, p + 2 + h * 2));
      });
    } else if (tur === 0x0180) {
      kimlikler = Array.from({ length: (boy - baslik) / 4 }, (_, i) => g.getUint32(y + baslik + i * 4, true));
    } else if (tur === 0x0102) {
      const e = y + baslik, ad = yazilar[g.getUint32(e + 4, true)];
      const nitBas = e + g.getUint16(e + 8, true), nitBoy = g.getUint16(e + 10, true), nitSayi = g.getUint16(e + 12, true);
      const nit = {};
      for (let i = 0; i < nitSayi; i++) {
        const a = nitBas + i * nitBoy, no = g.getUint32(a + 4, true);
        const deger = { yazi: yazilar[g.getUint32(a + 8, true)], sayi: g.getUint32(a + 16, true) };
        nit[kimlikler[no] || yazilar[no]] = deger;
      }
      if (ilk) {
        if (ad !== 'manifest') throw bozuk('bildirge bozuk');
        c.paket = nit.package?.yazi || '';
        c.surumKodu = nit[0x0101021b]?.sayi || 0;
        c.surum = nit[0x0101021c]?.yazi || '';
        ilk = false;
      } else if (ad === 'uses-permission' && nit[0x01010003]?.yazi) c.izinler.add(nit[0x01010003].yazi);
    }
    y += boy;
  }
  return c;
}

/** Uygulamanın kendi "araca bir kez bağlan" adımının açtığı izinler, aynı sırayla. */
const ACILAN = ['WRITE_SECURE_SETTINGS', 'RECORD_AUDIO', 'READ_CONTACTS', 'CALL_PHONE', 'ANSWER_PHONE_CALLS', 'READ_CALL_LOG', 'READ_PHONE_STATE', 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION'];

/** Dosyayı denetler; Asistan'ınsa kurulum için gereken bilgiyi verir, değilse ApkHata atar. */
export async function apkOku(v) {
  let b, ozetler;
  try {
    const son = zipSonu(v);
    ozetler = await imzalayanlar(v, son.liste);
    b = bildirgeOku(await zipDosyasi(v, son, 'AndroidManifest.xml'));
  } catch (e) {
    throw e instanceof ApkHata ? e : bozuk(String(e && e.message));
  }
  if (b.paket !== PAKET) throw new ApkHata('paket-baska', 'başka bir uygulama: ' + b.paket.slice(0, 100));
  if (!ozetler.every((o) => o === IMZA)) throw new ApkHata('imza-baska', 'başka bir imza');
  if (!(b.surumKodu > 0) || !/^[0-9A-Za-z.+-]{1,30}$/.test(b.surum)) throw bozuk('sürüm okunamadı');
  return {
    ad: 'Asistan', paket: PAKET, surum: b.surum, surumKodu: b.surumKodu,
    izinler: ACILAN.map((x) => 'android.permission.' + x).filter((x) => b.izinler.has(x)),
    uygulamaIzinleri: ['SYSTEM_ALERT_WINDOW', ...(b.izinler.has('android.permission.WRITE_SETTINGS') ? ['WRITE_SETTINGS'] : [])],
    bildirim: `${PAKET}/${PAKET}.BildirimServisi`, tus: `${PAKET}/${PAKET}.TusServisi`,
  };
}
