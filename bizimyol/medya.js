// Bizim Yol'un fotoğraf, video ve ses işleri (Android'deki Gorsel, Kaydedici, Kayit.dalga karşılığı).
// Ölçüler Android uygulamasıyla aynıdır: fotoğraf en çok 1600 piksel ve 285 KB, küçük hâli 14 KB, ses en çok iki dakika.

export const FOTO_UZUN = 1600, FOTO_EN_COK = 285000, KAPAK_EN_COK = 14000;
export const SES_EN_UZUN = 120000, SES_EN_KISA = 700;
/** Video tarayıcıda küçültülemez ve kısaltılamaz: Android'deki "olduğu gibi gönder" sınırı ve bir dakika kabul edilir. */
export const VIDEO_EN_COK = 30 << 20, VIDEO_EN_UZUN = 60500;

// mov da "video/mp4" diye verilir: içi aynı ailedendir, "quicktime" adını her tarayıcı kabul etmez
const TURLER = {m4a: 'audio/mp4', aac: 'audio/aac', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', mov: 'video/mp4', m4v: 'video/mp4', '3gp': 'video/3gpp', mkv: 'video/x-matroska'};

/** Dosya uzantısından tür; webm hem ses hem video olabildiği için mesajın türüne bakılır. */
export function turu(uzanti, ses) {
  if (uzanti === 'webm') return ses ? 'audio/webm' : 'video/webm';
  return TURLER[uzanti] || (ses ? 'audio/mp4' : 'application/octet-stream');
}

function tuval(en, boy) {
  const t = document.createElement('canvas');
  t.width = Math.max(1, Math.round(en));
  t.height = Math.max(1, Math.round(boy));
  return t;
}

function jpg(t, kalite) {
  return new Promise((tamam, olmadi) => t.toBlob(async b => {
    if (!b) return olmadi(new Error('resim yazılamadı'));
    tamam(new Uint8Array(await b.arrayBuffer()));
  }, 'image/jpeg', kalite));
}

/** Fotoğrafı açar; telefonun yan çektiği fotoğraf doğru yönde gelir. */
async function resimAc(blob) {
  if (window.createImageBitmap) {
    try {
      return await createImageBitmap(blob, {imageOrientation: 'from-image'});
    } catch (e) {
      // aşağıdaki yol denenir
    }
  }
  const adres = URL.createObjectURL(blob);
  try {
    const r = new Image();
    r.decoding = 'async';
    await new Promise((tamam, olmadi) => {
      r.onload = tamam;
      r.onerror = () => olmadi(new Error('resim açılamadı'));
      r.src = adres;
    });
    return r;
  } finally {
    setTimeout(() => URL.revokeObjectURL(adres), 1000);
  }
}

/** Çok küçültürken pürüz kalmasın diye adım adım yarıya inerek çizer. */
function kucult(kaynak, en, boy) {
  let k = kaynak, ke = kaynak.width, kb = kaynak.height;
  while (ke >= en * 2 && kb >= boy * 2) {
    const y = tuval(ke / 2, kb / 2);
    y.getContext('2d').drawImage(k, 0, 0, y.width, y.height);
    k = y;
    ke = y.width;
    kb = y.height;
  }
  const t = tuval(en, boy), c = t.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, t.width, t.height);
  c.imageSmoothingQuality = 'high';
  c.drawImage(k, 0, 0, t.width, t.height);
  return t;
}

/** Mesajla birlikte giden küçük hâl (en çok 14 KB). */
export async function kapakYap(kaynak) {
  let uzun = 340;
  for (;;) {
    const k = Math.min(1, uzun / Math.max(kaynak.width, kaynak.height));
    const t = kucult(kaynak, kaynak.width * k, kaynak.height * k);
    for (let q = 70; q >= 40; q -= 10) {
      const v = await jpg(t, q / 100);
      if (v.length <= KAPAK_EN_COK) return v;
    }
    uzun = Math.floor(uzun * 3 / 4);
    if (uzun < 24) throw new Error('küçük hâl yapılamadı');
  }
}

/** Fotoğrafı gönderilecek boya indirir: {veri, kapak, en, boy}. */
export async function fotoHazirla(blob) {
  const r = await resimAc(blob);
  const k = Math.min(1, FOTO_UZUN / Math.max(r.width, r.height));
  let t = kucult(r, r.width * k, r.height * k), v = null;
  for (let tur = 0; tur < 3; tur++) {
    for (let q = 84; q >= 60; q -= 8) {
      v = await jpg(t, q / 100);
      if (v.length <= FOTO_EN_COK) break;
    }
    if (v.length <= FOTO_EN_COK) break;
    t = kucult(t, t.width * 0.8, t.height * 0.8);
  }
  if (v.length > FOTO_EN_COK) v = await jpg(kucult(t, t.width * 0.6, t.height * 0.6), 0.6);
  return {veri: v, kapak: await kapakYap(t), en: t.width, boy: t.height};
}

/** Videonun süresi ve ilk anlarından bir kare: {ms, kapak}. Kare alınamazsa kapak null olur; video hiç açılamazsa hata. */
export function videoBilgi(blob) {
  return new Promise((tamam, olmadi) => {
    const adres = URL.createObjectURL(blob), v = document.createElement('video');
    let bitti = false, cizildi = false;
    const ms = () => Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration * 1000) : 0;
    const bitir = (sonuc, hata) => {
      if (bitti) return;
      bitti = true;
      clearTimeout(sure);
      v.onloadedmetadata = v.onloadeddata = v.onseeked = v.onerror = null;
      v.removeAttribute('src');
      v.load();
      setTimeout(() => URL.revokeObjectURL(adres), 500);
      if (hata) olmadi(hata);
      else tamam(sonuc);
    };
    // Süre okunduysa kare gelmese de video gider; hiçbir şey okunamadıysa açılamamıştır
    const sure = setTimeout(() => v.readyState >= 1 ? bitir({ms: ms(), kapak: null}) : bitir(null, new Error('video açılamadı')), 9000);
    const ciz = async () => {
      if (cizildi || bitti || v.videoWidth === 0) return;
      cizildi = true;
      let kapak = null;
      try {
        const t = tuval(v.videoWidth, v.videoHeight);
        t.getContext('2d').drawImage(v, 0, 0, t.width, t.height);
        kapak = await kapakYap(t);
      } catch (e) {
        kapak = null;
      }
      bitir({ms: ms(), kapak});
    };
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.onerror = () => bitir(null, new Error('video açılamadı'));
    // İlk kare çoğu zaman karanlıktır: biraz ilerisi alınır. iPhone kareyi ancak bir yere gidilince hazırlar.
    v.onloadedmetadata = () => {
      const hedef = Number.isFinite(v.duration) ? Math.min(0.4, v.duration / 3) : 0.1;
      try {
        v.currentTime = Math.max(0.05, hedef);
      } catch (e) {
        // gidilemedi: ilk kareyle yetinilir
      }
    };
    v.onseeked = ciz;
    v.onloadeddata = () => setTimeout(ciz, 700);
    v.src = adres;
    v.load();
  });
}

/** Balondaki çubuklar (Kayit.dalga): ses düzeyleri "adet" parçaya bölünür, her parça 1-9 arası bir rakam olur. */
export function dalga(duzeyler, adet = 34) {
  const r = new Array(adet).fill(0), n = duzeyler.length;
  let en = 1e-9;
  for (let i = 0; i < adet && n > 0; i++) {
    // Kısa kayıtta düzey sayısı çubuk sayısından azdır: her çubuk en yakın düzeyi alır
    const a = Math.min(n - 1, Math.floor(n * i / adet)), b = Math.min(n, Math.max(a + 1, Math.floor(n * (i + 1) / adet)));
    let t = 0;
    for (let j = a; j < b; j++) t += duzeyler[j] * duzeyler[j];
    r[i] = Math.sqrt(t / (b - a));
    en = Math.max(en, r[i]);
  }
  return r.map(x => String(Math.max(1, Math.min(9, Math.round(9 * Math.pow(x / en, 0.7)))))).join('');
}

/** Kaydın uzantısı ilk baytlarından anlaşılır: tarayıcının söylediği tür her zaman doğru olmaz. */
function sesUzantisi(v, tur) {
  if (v.length > 12 && v[4] === 0x66 && v[5] === 0x74 && v[6] === 0x79 && v[7] === 0x70) return 'm4a';
  if (v.length > 4 && v[0] === 0x1A && v[1] === 0x45 && v[2] === 0xDF && v[3] === 0xA3) return 'webm';
  if (v.length > 4 && v[0] === 0x4F && v[1] === 0x67 && v[2] === 0x67 && v[3] === 0x53) return 'ogg';
  return /mp4|aac|m4a/.test(tur) ? 'm4a' : /ogg/.test(tur) ? 'ogg' : 'webm';
}

/** Sesli mesaj kaydı. Mikrofon izni ilk kayıtta sorulur. */
export class Kaydedici {
  static desteklenir() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  }

  /** seviye(duzey 0-1, ms): çubukları ve süreyi çizmek için saniyede yirmi kez çağrılır. */
  async baslat(seviye) {
    // Düzey ölçeri dokunuşun içinde kurulur: iPhone sonradan kurulanı çalıştırmayabilir
    try {
      const Ses = window.AudioContext || window.webkitAudioContext;
      this.ses = new Ses();
      if (this.ses.state === 'suspended') this.ses.resume().catch(() => {});
    } catch (e) {
      this.ses = null;
    }
    try {
      this.akis = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, channelCount: 1}});
    } catch (e) {
      this._birak();
      throw e;
    }
    // Arabanın çalabildiği türler önce: AAC (m4a), olmazsa Opus (webm)
    const tur = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t)) || '';
    this.kayit = new MediaRecorder(this.akis, tur ? {mimeType: tur, audioBitsPerSecond: 32000} : {audioBitsPerSecond: 32000});
    this.tur = this.kayit.mimeType || tur;
    this.parcalar = [];
    this.duzeyler = [];
    this.kayit.ondataavailable = e => {
      if (e.data && e.data.size > 0) this.parcalar.push(e.data);
    };
    this.kayit.start();
    this.t0 = performance.now();
    try {
      const olcer = this.ses.createAnalyser();
      olcer.fftSize = 1024;
      this.ses.createMediaStreamSource(this.akis).connect(olcer);
      const v = new Uint8Array(olcer.fftSize);
      this.sayac = setInterval(() => {
        olcer.getByteTimeDomainData(v);
        let t = 0;
        for (let i = 0; i < v.length; i++) {
          const x = (v[i] - 128) / 128;
          t += x * x;
        }
        const d = Math.sqrt(t / v.length);
        this.duzeyler.push(d);
        if (seviye) seviye(d, this.sure());
      }, 50);
    } catch (e) {
      // Düzey ölçülemezse kayıt yine yapılır, çubuklar düz olur
      this.sayac = setInterval(() => seviye && seviye(0, this.sure()), 100);
    }
  }

  sure() {
    return Math.round(performance.now() - this.t0);
  }

  /** Kaydı bitirir: {veri, uzanti, ms, dalga}. */
  durdur() {
    return new Promise((tamam, olmadi) => {
      const ms = this.sure(), k = this.kayit;
      if (!k || k.state === 'inactive') return olmadi(new Error('kayıt yok'));
      k.onerror = () => {
        this._birak();
        olmadi(new Error('kayıt bozuldu'));
      };
      k.onstop = async () => {
        try {
          const v = new Uint8Array(await new Blob(this.parcalar, {type: this.tur}).arrayBuffer());
          // Düzey ölçülemediyse çubuklar boş gider: karşı taraf düz çizgi çizer
          const d = this.duzeyler.length >= 4 ? dalga(this.duzeyler) : '';
          this._birak();
          tamam({veri: v, uzanti: sesUzantisi(v, this.tur), ms, dalga: d});
        } catch (e) {
          this._birak();
          olmadi(e);
        }
      };
      k.stop();
    });
  }

  vazgec() {
    try {
      if (this.kayit && this.kayit.state !== 'inactive') {
        this.kayit.onstop = null;
        this.kayit.stop();
      }
    } catch (e) {
      // zaten durmuş
    }
    this._birak();
  }

  _birak() {
    clearInterval(this.sayac);
    if (this.akis) for (const t of this.akis.getTracks()) t.stop();
    if (this.ses && this.ses.close) this.ses.close().catch(() => {});
    this.akis = this.ses = null;
  }
}
