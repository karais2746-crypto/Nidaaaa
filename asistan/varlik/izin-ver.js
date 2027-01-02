// Arabadaki bir uygulamaya izin verme. Uygulamanın ne istediği arabadan okunur; seçili olanlar ADB komutlarıyla verilir;
// sonuç yine arabadan okunarak doğrulanır. Komutlara giren adlar ya bu dosyadaki sabitlerden ya da biçimi denetlenmiş
// paket ve bileşen adlarından gelir. Uygulamanın kendisi dışında arabanın hiçbir ayarına dokunulmaz.
import { IZINLER, secilebilir } from './izin-listesi.js?v=12';

const AP = 'android.permission.';
const PAKET = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;
const BILESEN = /^[A-Za-z][A-Za-z0-9_.]*\/[A-Za-z0-9_.$]+$/;
const IZIN_ADI = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/;

/** neden: paket-gecersiz | paket-yok */
export class IzinHata extends Error {
  constructor(neden, ileti) {
    super(ileti || neden);
    this.name = 'IzinHata';
    this.neden = neden;
  }
}

export const paketGecerli = (p) => typeof p === 'string' && p.length <= 200 && PAKET.test(p);

/** Listedeki "appops" satırları: arabadaki işlemin adı ve uygulamanın bunun için bildirmesi gereken izin. */
const APPOPS = {
  SYSTEM_ALERT_WINDOW: { islem: 'SYSTEM_ALERT_WINDOW', ister: AP + 'SYSTEM_ALERT_WINDOW' },
  GET_USAGE_STATS: { islem: 'GET_USAGE_STATS', ister: AP + 'PACKAGE_USAGE_STATS' },
  REQUEST_INSTALL_PACKAGES: { islem: 'REQUEST_INSTALL_PACKAGES', ister: AP + 'REQUEST_INSTALL_PACKAGES' },
  MANAGE_EXTERNAL_STORAGE: { islem: 'MANAGE_EXTERNAL_STORAGE', ister: AP + 'MANAGE_EXTERNAL_STORAGE', sdk: 30 },
  WRITE_SETTINGS: { islem: 'WRITE_SETTINGS', ister: AP + 'WRITE_SETTINGS' },
  MOCK_LOCATION: { islem: 'MOCK_LOCATION', komutta: 'android:mock_location', ister: AP + 'ACCESS_MOCK_LOCATION' },
};
/** Listedeki "hizmet" satırları: uygulamadaki hizmeti tanıtan eylem ve açık hizmetlerin tutulduğu ayar. */
const HIZMET = {
  BILDIRIM: { eylem: 'android.service.notification.NotificationListenerService', ayar: 'enabled_notification_listeners' },
  ERISILEBILIRLIK: { eylem: 'android.accessibilityservice.AccessibilityService', ayar: 'enabled_accessibility_services' },
};
/** Listedeki "Android 12+ / 13+" etiketinin arabadaki karşılığı. */
const SURUM_SDK = { 12: 31, 13: 33 };

/** Listedeki her seçilebilir satırın burada bir karşılığı var mı? (Liste büyürse unutulmasın diye sınamada bakılır.) */
export const karsiliksiz = () => IZINLER.filter(secilebilir).filter((x) => !(x.yol === 'pm' ? IZIN_ADI.test(x.ad) : x.yol === 'appops' ? APPOPS[x.k] : x.yol === 'doze' ? x.k === 'doze' : HIZMET[x.k])).map((x) => x.k);

const girinti = (s) => s.length - s.trimStart().length;
const tamBilesen = (b) => {
  const i = b.indexOf('/');
  const p = b.slice(0, i), s = b.slice(i + 1);
  return p + '/' + (s.startsWith('.') ? p + s : s);
};
const listeOku = (deger) => deger.trim().split(':').map((x) => x.trim()).filter((x) => x && x !== 'null');
const kisalt = (y) => (y.length > 300 ? y.slice(0, 300) + '…' : y);

// ------------------------------------------------------------------ arabadan okuma

/** Arabanın Android sürümü (SDK) ve ekrandaki kullanıcının numarası. Okunamayan 0 sayılır. */
export async function arabaBilgisi(adb) {
  const sdk = parseInt(await adb.calistir('getprop ro.build.version.sdk'), 10);
  const k = (await adb.calistir('am get-current-user')).trim();
  return { sdk: Number.isInteger(sdk) && sdk > 0 && sdk < 1000 ? sdk : 0, kullanici: /^\d{1,4}$/.test(k) ? Number(k) : 0 };
}

/** Arabaya sonradan kurulmuş uygulamaların paket adları (sıralı). */
export async function uygulamalar(adb, arac) {
  const oku = (cikti) => [...new Set(cikti.split('\n').map((s) => s.trim().replace(/^package:/, '')).filter(paketGecerli))].sort();
  const l = oku(await adb.calistir(`pm list packages -3 --user ${arac.kullanici}`));
  return l.length ? l : oku(await adb.calistir('pm list packages -3'));
}

/**
 * "dumpsys package <paket>" çıktısını okur.
 * Dönen: { var, istenen: Set, verilen: Set, hizmet: { BILDIRIM: [bileşen], ERISILEBILIRLIK: [bileşen] }, hedefSdk }
 */
export function dokumOku(dokum, paket, kullanici = 0) {
  const s = dokum.split('\n');
  const sonuc = { var: false, istenen: new Set(), verilen: new Set(), hizmet: { BILDIRIM: [], ERISILEBILIRLIK: [] }, hedefSdk: 0 };

  // Hizmetler: "Service Resolver Table:" bölümünde, eylem adının altında girintili duran bileşenler
  let i = s.findIndex((x) => x.trim() === 'Service Resolver Table:');
  if (i >= 0) {
    const taban = girinti(s[i]);
    let eylem = null, eylemGirinti = 0;
    for (i++; i < s.length && (!s[i].trim() || girinti(s[i]) > taban); i++) {
      const yalin = s[i].trim();
      if (!yalin) continue;
      const g = girinti(s[i]);
      const baslik = Object.keys(HIZMET).find((k) => yalin === HIZMET[k].eylem + ':');
      if (baslik) {
        eylem = baslik;
        eylemGirinti = g;
        continue;
      }
      if (eylem && g <= eylemGirinti) eylem = null;
      if (!eylem) continue;
      const m = yalin.match(/^[0-9a-f]+ (\S+)/);
      if (m && BILESEN.test(m[1]) && m[1].startsWith(paket + '/') && !sonuc.hizmet[eylem].includes(tamBilesen(m[1]))) sonuc.hizmet[eylem].push(tamBilesen(m[1]));
    }
  }

  // Paketin kendi bölümü: "Package [paket] (…):" satırından, aynı ya da daha az girintili ilk satıra kadar
  const bas = s.findIndex((x) => x.trim().startsWith(`Package [${paket}]`));
  if (bas < 0) return sonuc;
  sonuc.var = true;
  const pg = girinti(s[bas]);
  let kul = null, blok = '';
  for (let j = bas + 1; j < s.length; j++) {
    const yalin = s[j].trim();
    if (!yalin) continue;
    if (girinti(s[j]) <= pg) break;
    let m;
    if ((m = yalin.match(/^User (\d+):/))) {
      kul = Number(m[1]);
      blok = '';
      continue;
    }
    if ((m = yalin.match(/\btargetSdk=(\d+)/))) sonuc.hedefSdk = Number(m[1]);
    if ((m = yalin.match(/^(\S+): granted=(true|false)/))) {
      // kurulumda verilenler herkes içindir; çalışırken verilenlere ekrandaki kullanıcı için bakılır
      if (m[2] === 'true' && IZIN_ADI.test(m[1]) && (blok === 'kurulum' || (blok === 'calisma' && kul === kullanici))) sonuc.verilen.add(m[1]);
      continue;
    }
    if (/^[A-Za-z][A-Za-z ]*:$/.test(yalin)) {
      blok = yalin === 'requested permissions:' ? 'istenen' : yalin === 'install permissions:' ? 'kurulum' : yalin === 'runtime permissions:' ? 'calisma' : '';
      continue;
    }
    if (blok === 'istenen') {
      const ad = yalin.split(/[:\s,]/)[0];
      if (IZIN_ADI.test(ad)) sonuc.istenen.add(ad);
    }
  }
  return sonuc;
}

/** "appops get" çıktısından işlemlerin geçerli kipini çıkarır: uygulamanın kimliğine (uid) konmuş kip varsa o geçerlidir. */
export function appopsOku(cikti) {
  const uid = new Map(), paket = new Map();
  for (const satir of cikti.split('\n')) {
    const m = satir.trim().match(/^(Uid mode: )?([A-Z][A-Z0-9_]*): ([a-z]+)\b/);
    if (m) (m[1] ? uid : paket).set(m[2], m[3]);
  }
  const sonuc = new Map(paket);
  for (const [islem, kip] of uid) if (kip !== 'default') sonuc.set(islem, kip);
  return sonuc;
}

/** Uygulamanın arabadaki şu anki durumu. */
export async function durumOku(adb, paket, arac) {
  if (!paketGecerli(paket)) throw new IzinHata('paket-gecersiz');
  const u = arac.kullanici;
  const d = dokumOku(await adb.calistir(`dumpsys package '${paket}'`), paket, u);
  if (!d.var) throw new IzinHata('paket-yok');
  const appops = appopsOku(await adb.calistir(`appops get --user ${u} '${paket}'`));
  const pil = (await adb.calistir('dumpsys deviceidle whitelist')).split('\n').some((x) => x.trim().split(',')[1] === paket);
  const acikHizmet = {};
  for (const k of Object.keys(HIZMET)) {
    acikHizmet[k] = new Set(listeOku(await adb.calistir(`settings --user ${u} get secure ${HIZMET[k].ayar}`)).filter((x) => BILESEN.test(x)).map(tamBilesen));
  }
  return { ...d, appops, pil, acikHizmet };
}

// ------------------------------------------------------------------ ne verilecek

/** Listedeki satırın bu uygulamada ve bu arabada karşılığı varsa { acik }, yoksa null. */
export function uygunluk(x, durum, arac) {
  const surumTamam = (gerek) => !gerek || !arac.sdk || arac.sdk >= gerek;
  if (x.yol === 'pm') return durum.istenen.has(x.ad) && surumTamam(SURUM_SDK[x.surum]) ? { acik: durum.verilen.has(x.ad) } : null;
  if (x.yol === 'appops') {
    const a = APPOPS[x.k];
    return a && durum.istenen.has(a.ister) && surumTamam(a.sdk) ? { acik: durum.appops.get(a.islem) === 'allow' } : null;
  }
  if (x.yol === 'doze') return { acik: durum.pil };
  if (x.yol === 'servis' && HIZMET[x.k]) {
    const b = durum.hizmet[x.k];
    return b.length ? { acik: b.every((c) => durum.acikHizmet[x.k].has(c)) } : null;
  }
  return null;
}

/**
 * Uygulama için dökümü çıkarır. secili: panelde açık bırakılan kimlikler (Set).
 * Dönen: { satirlar: [{ x, hal }], obur: [{ ad, x, verili, surum }] }
 *   hal: var (zaten açık) | verilecek (panelde açık) | kapali (panelde kapalı)
 *   obur: uygulamanın istediği, ama buradan verilmeyen izinler (kendiliğinden, verilemez, bu arabada yok, listede yok)
 */
export function planla(durum, arac, secili) {
  const satirlar = [];
  const karsilanan = new Set();
  for (const x of IZINLER.filter(secilebilir)) {
    const u = uygunluk(x, durum, arac);
    if (!u) continue;
    satirlar.push({ x, hal: u.acik ? 'var' : secili.has(x.k) ? 'verilecek' : 'kapali' });
    if (x.yol === 'pm') karsilanan.add(x.ad);
    if (x.yol === 'appops') karsilanan.add(APPOPS[x.k].ister);
  }
  const bilinen = new Map(IZINLER.map((x) => [x.ad, x]));
  const obur = [...durum.istenen].filter((ad) => !karsilanan.has(ad)).sort().map((ad) => {
    const x = bilinen.get(ad) || null;
    return { ad, x, verili: durum.verilen.has(ad), surum: !!(x && secilebilir(x) && x.surum) };
  });
  return { satirlar, obur };
}

/** Arabanın verdiği hata yazısının kullanıcıya söylenecek hâli. */
export function nedenSozu(cikti) {
  if (!cikti) return 'Araba komutu kabul etti ama izin açılmadı.';
  if (cikti === 'liste-okunamadi') return 'Arabadaki hizmet listesi okunamadı; dokunmadım.';
  if (/has not requested permission/i.test(cikti)) return 'Uygulama bu izni istemiyor.';
  if (/not a changeable permission type/i.test(cikti)) return 'Araba bu izni dışarıdan verdirmiyor.';
  if (/Unknown permission/i.test(cikti)) return 'Bu arabada böyle bir izin yok.';
  if (/Unknown operation|Unknown op\b/i.test(cikti)) return 'Bu arabada böyle bir yetki yok.';
  if (/Unknown package|Unable to find package|No UID for/i.test(cikti)) return 'Uygulama arabada bulunamadı.';
  if (/SecurityException|Permission denial|not allowed|Neither user/i.test(cikti)) return 'Araba izin vermedi.';
  return 'Araba kabul etmedi.';
}

// ------------------------------------------------------------------ verme

/**
 * Seçilen izinleri verir. kimlikler: listedeki kimlikler. izinli (varsa): yalnız bu kümedekiler verilir (paneldeki seçim).
 * ilerle({ sira, toplam, x }): her izinden önce çağrılır. gunluk(satir): ayrıntı kaydı.
 * Dönen: [{ x, sonuc: verildi | vardi | olmadi, neden }] (sonuç komutun yazdığına değil, arabadan yeniden okunan duruma göre belirlenir)
 */
export async function ver(adb, paket, kimlikler, arac, { izinli = null, ilerle = () => {}, gunluk = () => {} } = {}) {
  if (!paketGecerli(paket)) throw new IzinHata('paket-gecersiz');
  const u = arac.kullanici;
  const komut = async (k) => {
    const y = await adb.calistir(k);
    gunluk('$ ' + k + (y ? ' → ' + kisalt(y) : ''));
    return y;
  };
  const once = await durumOku(adb, paket, arac);
  const isler = IZINLER.filter((x) => secilebilir(x) && kimlikler.includes(x.k) && (!izinli || izinli.has(x.k)))
    .map((x) => ({ x, u: uygunluk(x, once, arac) }))
    .filter((i) => i.u);
  const cikti = new Map();
  let sira = 0;
  for (const { x, u: uy } of isler) {
    ilerle({ sira: ++sira, toplam: isler.length, x });
    if (uy.acik) continue;
    let y = '';
    if (x.yol === 'pm') {
      y = await komut(`pm grant --user ${u} '${paket}' ${x.ad}`);
    } else if (x.yol === 'appops') {
      const a = APPOPS[x.k], ad = a.komutta || a.islem;
      y = await komut(`appops set --user ${u} '${paket}' ${ad} allow`);
      // Kip uygulamanın kimliğine (uid) konmuşsa paket için verilen yetmez: o zaman kimliğe de verilir
      if (!/error|exception/i.test(y) && appopsOku(await adb.calistir(`appops get --user ${u} '${paket}'`)).get(a.islem) !== 'allow') {
        y += await komut(`appops set --user ${u} --uid '${paket}' ${ad} allow`);
      }
    } else if (x.yol === 'doze') {
      y = await komut(`dumpsys deviceidle whitelist +${paket}`);
      if (/^Added\b/.test(y)) y = '';
    } else if (x.k === 'BILDIRIM') {
      for (const b of once.hizmet.BILDIRIM) y += await komut(`cmd notification allow_listener '${b}' ${u}`);
    } else if (x.k === 'ERISILEBILIRLIK') {
      // Arabada açık olan başka hizmetlere dokunmadan uygulamanınki listeye eklenir
      const eski = listeOku(await komut(`settings --user ${u} get secure ${HIZMET.ERISILEBILIRLIK.ayar}`));
      if (!eski.every((b) => BILESEN.test(b))) {
        y = 'liste-okunamadi';
      } else {
        const yeni = [...eski, ...once.hizmet.ERISILEBILIRLIK.filter((b) => !eski.some((e) => tamBilesen(e) === b))];
        y = await komut(`settings --user ${u} put secure ${HIZMET.ERISILEBILIRLIK.ayar} '${yeni.join(':')}'`);
        // Liste gerçekten yazıldıysa erişilebilirlik açılır; yazılamadıysa arabanın ayarı olduğu gibi kalır
        const yazilan = listeOku(await adb.calistir(`settings --user ${u} get secure ${HIZMET.ERISILEBILIRLIK.ayar}`)).filter((e) => BILESEN.test(e)).map(tamBilesen);
        if (once.hizmet.ERISILEBILIRLIK.every((c) => yazilan.includes(c))) y += await komut(`settings --user ${u} put secure accessibility_enabled 1`);
      }
    }
    cikti.set(x.k, y.trim());
  }
  const sonra = await durumOku(adb, paket, arac);
  return isler.map(({ x, u: uy }) => {
    if (uy.acik) return { x, sonuc: 'vardi', neden: '' };
    const s = uygunluk(x, sonra, arac);
    return s && s.acik ? { x, sonuc: 'verildi', neden: '' } : { x, sonuc: 'olmadi', neden: nedenSozu(cikti.get(x.k) || '') };
  });
}
