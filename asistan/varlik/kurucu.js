// Kurulumun adımları: dosyayı arabaya gönder, kur, Asistan'ın kendi izinlerini aç, doğrula.
// Yalnız Asistan'ın paketine ve onun izinlerine dokunur; arabanın başka hiçbir ayarını değiştirmez.

/** kod: kurulamadi | imza-farkli | eski-surum | yer-yok | uyumsuz | dogrulanamadi | bilgi-bozuk */
export class KurulumHata extends Error {
  constructor(kod, ileti, ham = '') {
    super(ileti);
    this.name = 'KurulumHata';
    this.kod = kod;
    this.ham = ham;
  }
}

const GUVENLI = /^[A-Za-z0-9_.$/]+$/;

/** Sürüm bilgisinin (surum.json) komutlara güvenle konabilecek biçimde olduğunu denetler. */
export function bilgiDenetle(b) {
  const yazilar = [b && b.paket, b && b.bildirim, b && b.tus, ...((b && b.izinler) || []), ...((b && b.uygulamaIzinleri) || [])];
  const iyi =
    b && Number.isInteger(b.surumKodu) && b.surumKodu > 0 && Number.isInteger(b.boy) && b.boy > 0 &&
    typeof b.sha256 === 'string' && /^[0-9a-f]{64}$/.test(b.sha256) &&
    yazilar.every((y) => typeof y === 'string' && GUVENLI.test(y));
  if (!iyi) throw new KurulumHata('bilgi-bozuk', 'sürüm bilgisi okunamadı');
  return b;
}

/** "pm install" çıktısını yorumlar. */
export function kurulumSonucu(cikti) {
  if (/(^|\n)Success\b/.test(cikti)) return { tamam: true };
  const m = cikti.match(/Failure \[([A-Z_]+)/);
  const ad = m ? m[1] : '';
  let kod = 'kurulamadi';
  if (ad === 'INSTALL_FAILED_UPDATE_INCOMPATIBLE' || ad === 'INSTALL_FAILED_SHARED_USER_INCOMPATIBLE') kod = 'imza-farkli';
  else if (ad === 'INSTALL_FAILED_VERSION_DOWNGRADE') kod = 'eski-surum';
  else if (ad === 'INSTALL_FAILED_INSUFFICIENT_STORAGE') kod = 'yer-yok';
  else if (ad === 'INSTALL_FAILED_OLDER_SDK' || ad === 'INSTALL_FAILED_NO_MATCHING_ABIS') kod = 'uyumsuz';
  return { tamam: false, kod, ad };
}

function ayniBilesen(a, b) {
  const ac = (x) => {
    const i = x.indexOf('/');
    if (i < 0) return x;
    const paket = x.slice(0, i), sinif = x.slice(i + 1);
    return paket + '/' + (sinif.startsWith('.') ? paket + sinif : sinif);
  };
  return ac(a) === ac(b);
}

/**
 * adb: tanışmış bağlantı. apk: Uint8Array. bilgi: surum.json içeriği.
 * ilerle({ adim, oran }): adim = gonder | kur | izin | son; oran 0..1.
 * gunluk(satir): ayrıntı kaydı.
 * Dönen: { ilkKurulum, uyarilar: [...] } (uyarılar: açılamayan izinler; kurulumu durdurmaz).
 */
export async function kur(adb, apk, bilgi, { ilerle = () => {}, gunluk = () => {} } = {}) {
  bilgiDenetle(bilgi);
  const p = bilgi.paket;
  const yol = `/data/local/tmp/asistan-${bilgi.surumKodu}.apk`;
  const uyarilar = [];

  const komut = async (k, zamanMs) => {
    const y = await adb.calistir(k, zamanMs ? { zamanMs } : undefined);
    gunluk('$ ' + k + (y ? ' → ' + (y.length > 300 ? y.slice(0, 300) + '…' : y) : ''));
    return y;
  };
  // İzin komutu: hata yazarsa kurulumu durdurmaz, uyarı olarak biriktirilir
  const izin = async (k, ad) => {
    const y = await komut(k);
    if (/exception|error|not found|unknown|denied|failure/i.test(y)) uyarilar.push(ad);
  };

  // Asistan arabada zaten varsa bu bir güncellemedir
  const ilkKurulum = !/versionCode=\d+/.test(await komut(`dumpsys package ${p} | grep versionCode`));

  ilerle({ adim: 'gonder', oran: 0 });
  gunluk(`Dosya gönderiliyor: ${apk.length} bayt → ${yol}`);
  await adb.gonder(yol, apk, { mod: 0o644, ilerleme: (g, t) => ilerle({ adim: 'gonder', oran: t ? g / t : 1 }) });

  ilerle({ adim: 'kur', oran: 0 });
  let sonuc;
  try {
    const cikti = await komut(`pm install -r '${yol}'`, 300000);
    sonuc = kurulumSonucu(cikti);
    if (!sonuc.tamam) throw new KurulumHata(sonuc.kod, 'kurulamadı' + (sonuc.ad ? ': ' + sonuc.ad : ''), cikti);
  } finally {
    // Gönderilen dosya her durumda silinir
    try {
      await komut(`rm -f '${yol}'`);
    } catch {
      /* bağlantı koptuysa silinemez; araç yeniden açılınca geçici klasör temizlenir */
    }
  }

  const isler = [];
  for (const x of bilgi.izinler) isler.push(() => izin(`pm grant ${p} ${x}`, x.replace('android.permission.', '')));
  for (const x of bilgi.uygulamaIzinleri) isler.push(() => izin(`appops set ${p} ${x} allow`, x));
  isler.push(() => izin(`dumpsys deviceidle whitelist +${p}`, 'arka planda çalışma'));
  isler.push(() => izin(`cmd notification allow_listener ${bilgi.bildirim}`, 'bildirim okuma'));
  // Tuş kontrolü yalnız ilk kurulumda açılır: güncellemede kullanıcının uygulama içindeki seçimi (açık ya da kapalı) olduğu gibi kalır
  if (ilkKurulum) isler.push(async () => {
    // Arabada açık olan başka hizmetlere dokunmadan Asistan'ınki listeye eklenir
    const simdiki = (await komut('settings get secure enabled_accessibility_services')).trim();
    const oburleri = simdiki.split(':').filter((x) => x && x !== 'null' && !ayniBilesen(x, bilgi.tus));
    if (!oburleri.every((x) => GUVENLI.test(x))) {
      uyarilar.push('tuş kontrolü');
      return;
    }
    await izin(`settings put secure enabled_accessibility_services '${[...oburleri, bilgi.tus].join(':')}'`, 'tuş kontrolü');
    await izin('settings put secure accessibility_enabled 1', 'tuş kontrolü');
  });
  ilerle({ adim: 'izin', oran: 0 });
  for (let i = 0; i < isler.length; i++) {
    await isler[i]();
    ilerle({ adim: 'izin', oran: (i + 1) / isler.length });
  }

  ilerle({ adim: 'son', oran: 0 });
  const kurulu = await komut(`dumpsys package ${p} | grep versionCode`);
  const m = kurulu.match(/versionCode=(\d+)/);
  if (!m || Number(m[1]) !== bilgi.surumKodu) throw new KurulumHata('dogrulanamadi', 'kurulan sürüm doğrulanamadı', kurulu);
  ilerle({ adim: 'son', oran: 1 });
  return { ilkKurulum, uyarilar: [...new Set(uyarilar)] };
}

/** Verinin SHA-256 özeti (küçük harfli onaltılık). */
export async function ozet256(veri) {
  const o = new Uint8Array(await crypto.subtle.digest('SHA-256', veri));
  let s = '';
  for (const b of o) s += b.toString(16).padStart(2, '0');
  return s;
}
