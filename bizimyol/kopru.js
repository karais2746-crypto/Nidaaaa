// Bizim Yol köprüsünün tarayıcıdaki karşılığı. Android'deki com.bizimyol.ortak ile aynı dili konuşur:
// aynı aktarma noktaları (web kapılarından), aynı konular, aynı şifreleme. Arabadaki Asistan farkı görmez.
// Kaynak: ortak/java/com/bizimyol/ortak (Kod, Sifre, Mqtt, Eslesme, Mesaj, Konum, Kopru). Adlar bilerek aynı tutuldu.

const yazici = new TextEncoder(), okuyucu = new TextDecoder();
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Adres içinde kullanılabilen, dolgusuz base64. */
export function b64(v) {
  let b = '';
  for (let i = 0; i < v.length; i += 3) {
    const n = v[i] << 16 | (i + 1 < v.length ? v[i + 1] : 0) << 8 | (i + 2 < v.length ? v[i + 2] : 0);
    b += B64[n >> 18] + B64[n >> 12 & 63];
    if (i + 1 < v.length) b += B64[n >> 6 & 63];
    if (i + 2 < v.length) b += B64[n & 63];
  }
  return b;
}

export function b64coz(s) {
  const o = new Uint8Array(Math.floor(s.length * 3 / 4));
  let n = 0, k = 0, y = 0;
  for (let i = 0; i < s.length; i++) {
    const x = B64.indexOf(s[i]);
    if (x < 0) throw new Error('bozuk base64');
    n = (n << 6 | x) & 0xffffff;
    k += 6;
    if (k >= 8) {
      k -= 8;
      o[y++] = n >> k & 255;
    }
  }
  return o;
}

function onalti(v) {
  let b = '';
  for (const x of v) b += (x >> 4).toString(16) + (x & 15).toString(16);
  return b;
}

function rastgele(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

export function yeniKimlik(bayt) {
  return b64(rastgele(bayt));
}

const simdi = () => Date.now();
/** Json.sayi: sayıysa tam kısmı, sayı yazılmış metinse o, değilse 0. */
function S(j, ad) {
  const x = j == null ? undefined : j[ad];
  if (typeof x === 'number') return Math.trunc(x);
  if (typeof x === 'string' && /^[+-]?\d+$/.test(x)) return parseInt(x, 10);
  return 0;
}
/** Json.metin */
function M(j, ad) {
  const x = j == null ? undefined : j[ad];
  return typeof x === 'string' ? x : null;
}
function nesneMi(j) {
  return j !== null && typeof j === 'object' && !Array.isArray(j);
}
function cozJson(duz) {
  try {
    return JSON.parse(okuyucu.decode(duz));
  } catch (e) {
    return undefined;
  }
}

// ---------------------------------------------------------------------------------------------- Kod

const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** İki cihazı birbirine bağlayan kod. Araç üretir, telefon karekoddan okur ya da elle yazılır. */
export const Kod = {
  BOY: 16,
  ON: 'BIZIMYOL:',

  uret() {
    const r = rastgele(15);
    let b = '';
    for (let i = 0; i < 15; i++) b += ABC[r[i] & 31];
    return b + Kod.denet(b);
  },

  /** Son harf denetim harfidir: yanlış yazılan kod hemen anlaşılır. */
  denet(s) {
    let t = 7;
    for (let i = 0; i < 15; i++) t += (2 * i + 1) * ABC.indexOf(s[i]);
    return ABC[t & 31];
  },

  /** Elle yazılanı düzeltir: boşluk, tire, küçük harf, O yerine 0, I ve L yerine 1. Kod değilse null. */
  duzelt(s) {
    if (s == null) return null;
    let b = '';
    for (let c of s.toUpperCase()) {
      if (c === 'O') c = '0';
      else if (c === 'I' || c === 'L' || c === 'İ') c = '1';
      else if (c === 'U') c = 'V';
      if (ABC.includes(c)) b += c;
      else if (c !== ' ' && c !== '-' && c !== '\u00A0') return null;
    }
    return b.length === 16 && b[15] === Kod.denet(b) ? b : null;
  },

  /** Okunur biçim: dörderli. */
  guzel(kod) {
    return kod.replace(/(.{4})(?=.)/g, '$1 ');
  },

  karekod(kod) {
    return Kod.ON + kod;
  },

  /** Okunan karekod bizimse kodu, değilse null. */
  karekoddan(s) {
    return s != null && s.startsWith(Kod.ON) ? Kod.duzelt(s.substring(Kod.ON.length)) : null;
  },

  /** Buluşma yeri ile anahtar: {oda, sifre}. */
  async turet(kod) {
    const k = await crypto.subtle.importKey('raw', yazici.encode(kod), 'PBKDF2', false, ['deriveBits']);
    const h = new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', salt: yazici.encode('bizim-yol/1'), iterations: 20000, hash: 'SHA-256'}, k, 512));
    return {oda: b64(h.subarray(0, 32)), sifre: h.slice(32, 64)};
  },

  /** Saklamak için: bir daha türetilmez. */
  metin(a) {
    return a.oda + '.' + onalti(a.sifre);
  },

  metinden(s) {
    if (typeof s !== 'string' || s.indexOf('.') !== 43 || s.length !== 43 + 1 + 64 || !/^[0-9a-f]{64}$/.test(s.substring(44))) return null;
    const k = new Uint8Array(32);
    for (let i = 0; i < 32; i++) k[i] = parseInt(s.substring(44 + 2 * i, 46 + 2 * i), 16);
    return {oda: s.substring(0, 43), sifre: k};
  },
};

// ---------------------------------------------------------------------------------------------- Sifre

/** AES-256-GCM. Aradaki aktarıcı içeriği okuyamaz, değiştiremez; başka konuya taşıyamaz. */
export class Sifre {
  constructor(k) {
    this.k = k;
  }

  static async kur(anahtar) {
    return new Sifre(await crypto.subtle.importKey('raw', anahtar, 'AES-GCM', false, ['encrypt', 'decrypt']));
  }

  async kapat(duz, konu) {
    const tek = rastgele(12);
    const c = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv: tek, additionalData: yazici.encode(konu), tagLength: 128}, this.k, duz));
    const o = new Uint8Array(12 + c.length);
    o.set(tek);
    o.set(c, 12);
    return o;
  }

  /** Bizim değilse ya da bozulduysa null. */
  async ac(v, konu) {
    if (v.length < 12 + 16) return null;
    try {
      return new Uint8Array(await crypto.subtle.decrypt({name: 'AES-GCM', iv: v.subarray(0, 12), additionalData: yazici.encode(konu), tagLength: 128}, this.k, v.subarray(12)));
    } catch (e) {
      return null;
    }
  }
}

// ---------------------------------------------------------------------------------------------- Sunucu

/** Hesap istemeyen, herkese açık üç nokta: Android uygulamasının bağlandığı noktaların web kapıları. */
export const ORTAK = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];

function sunucuAdi(adres) {
  try {
    const u = new URL(adres);
    return u.hostname + (u.port && !adres.startsWith('wss:') ? ':' + u.port : '');
  } catch (e) {
    return adres;
  }
}

// ---------------------------------------------------------------------------------------------- Mqtt

const EN_COK = 1 << 20;
/** Yuvada bekleyen küçük tutulur: büyük dosya giderken yazılan mesaj arkada kalmasın. */
const YUVA = 40 << 10;

class Paket {
  constructor() {
    this.b = [];
  }

  bayt(x) {
    this.b.push(x & 255);
  }

  sayi(n) {
    this.b.push(n >> 8 & 255, n & 255);
  }

  dizi(v) {
    this.sayi(v.length);
    for (let i = 0; i < v.length; i++) this.b.push(v[i]);
  }

  metin(s) {
    this.dizi(yazici.encode(s));
  }

  /** veri: sona eklenecek ham baytlar (kopyalanmadan). */
  bitir(bas, veri) {
    const ek = veri ? veri.length : 0;
    let n = this.b.length + ek;
    const u = [];
    do {
      u.push(n > 127 ? n & 127 | 128 : n);
      n >>= 7;
    } while (n > 0);
    const o = new Uint8Array(1 + u.length + this.b.length + ek);
    o[0] = bas;
    o.set(u, 1);
    o.set(this.b, 1 + u.length);
    if (veri) o.set(veri, 1 + u.length + this.b.length);
    return o;
  }
}

/** Tek bağlantılık, küçük MQTT 3.1.1 istemcisi (WebSocket üstünde). Kopunca biter; yeniden bağlanmak için yenisi kurulur. */
export class Mqtt {
  /** d: {baglandi(m), mesaj(m, konu, veri, saklanan), alindi(m, no), yanit(m), koptu(m, neden)} */
  constructor(adres, d) {
    this.adres = adres;
    this.d = d;
    this.kuyruk = [];
    /** Dosya parçaları yalnızca bekleyen başka bir şey yokken gider. */
    this.agir = [];
    this.bitti = false;
    this.kabul = false;
    this.no = 0;
    this.sonYazma = 0;
    this.sonTampon = 0;
    this.gelen = new Uint8Array(0);
    this.ws = null;
    this.sure = null;
    this.pompaci = null;
  }

  /** Son istek (vasiyet), bağlantı habersiz koparsa aktarıcının bizim adımıza yayınlayacağıdır. */
  baslat(kimlik, canlilikSn, sonKonu, sonVeri) {
    let ws;
    try {
      ws = Mqtt.yuva(this.adres);
    } catch (e) {
      setTimeout(() => this.kapat('açılamadı: ' + e.message), 0);
      return;
    }
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    this.sure = setTimeout(() => this.kapat('zaman aşımı'), 15000);
    ws.onopen = () => {
      if (this.bitti) return;
      const p = new Paket();
      p.metin('MQTT');
      p.bayt(4);
      // temiz oturum, son istek QoS 1 ve saklanan
      p.bayt(sonKonu == null ? 0x02 : 0x02 | 0x04 | 0x08 | 0x20);
      p.sayi(canlilikSn);
      p.metin(kimlik);
      if (sonKonu != null) {
        p.metin(sonKonu);
        p.dizi(sonVeri);
      }
      this._gonder(p.bitir(0x10));
    };
    ws.onmessage = e => {
      if (this.bitti || !(e.data instanceof ArrayBuffer)) return;
      try {
        this._oku(new Uint8Array(e.data));
      } catch (x) {
        this.kapat(x.message || String(x));
      }
    };
    ws.onerror = () => {
      // ardından onclose gelir
    };
    ws.onclose = e => this.kapat(this.kabul ? 'kapandı' + (e && e.code ? ' ' + e.code : '') : 'bağlanamadı' + (e && e.code ? ' ' + e.code : ''));
  }

  _oku(v) {
    if (this.gelen.length === 0) this.gelen = v;
    else {
      const y = new Uint8Array(this.gelen.length + v.length);
      y.set(this.gelen);
      y.set(v, this.gelen.length);
      this.gelen = y;
    }
    while (!this.bitti) {
      const g = this.gelen;
      if (g.length < 2) return;
      let n = 0, k = 0, i = 1, b;
      do {
        if (i >= g.length) return;
        b = g[i++];
        n |= (b & 127) << k;
        k += 7;
        if (k > 28) throw new Error('bozuk uzunluk');
      } while (b & 128);
      if (n > EN_COK) throw new Error('çok büyük paket ' + n);
      if (g.length < i + n) return;
      const bas = g[0], p = g.subarray(i, i + n);
      this.gelen = g.subarray(i + n);
      this._paket(bas, p);
    }
  }

  _paket(b, v) {
    if (!this.kabul) {
      if (b >> 4 !== 2 || v.length < 2) throw new Error('beklenmeyen yanıt ' + b);
      if (v[1] !== 0) throw new Error('kabul edilmedi, kod ' + v[1]);
      this.kabul = true;
      clearTimeout(this.sure);
      this.sure = null;
      this.d.baglandi(this);
      this._pompa();
      return;
    }
    switch (b >> 4) {
      case 3: {
        const n = v[0] << 8 | v[1], q = b >> 1 & 3;
        let i = 2 + n;
        const konu = okuyucu.decode(v.subarray(2, i));
        if (q > 0) {
          this._koy(new Uint8Array([0x40, 2, v[i], v[i + 1]]));
          i += 2;
        }
        this.d.mesaj(this, konu, v.slice(i), (b & 1) !== 0);
        break;
      }
      case 4:
        this.d.alindi(this, v[0] << 8 | v[1]);
        break;
      case 13:
        this.d.yanit(this);
        break;
      default:
        // abonelik onayı
        break;
    }
  }

  _sira() {
    this.no = this.no % 65535 + 1;
    return this.no;
  }

  abone(...konular) {
    const p = new Paket();
    p.sayi(this._sira());
    for (const k of konular) {
      p.metin(k);
      p.bayt(1);
    }
    this._koy(p.bitir(0x82));
  }

  birak(konu) {
    const p = new Paket();
    p.sayi(this._sira());
    p.metin(konu);
    this._koy(p.bitir(0xA2));
  }

  /** QoS 1 ise paket numarasını döner. etiket: dosya parçasıysa dosyanın kimliği, değilse null. */
  yay(konu, veri, kesin, sakla, etiket) {
    const p = new Paket();
    p.metin(konu);
    const n = kesin ? this._sira() : 0;
    if (kesin) p.sayi(n);
    const v = p.bitir(0x30 | (kesin ? 2 : 0) | (sakla ? 1 : 0), veri);
    if (etiket == null) {
      this._koy(v);
      return n;
    }
    if (this.bitti) return n;
    this.agir.push({p: v, no: n, etiket});
    this._pompa();
    return n;
  }

  /** Daha yola çıkmamış parçaları geri çeker; geri çekilenlerin numaraları döner. */
  iptal(etiket) {
    const l = [];
    this.agir = this.agir.filter(a => {
      if (a.etiket !== etiket) return true;
      l.push(a.no);
      return false;
    });
    return l;
  }

  yokla() {
    this._koy(new Uint8Array([0xC0, 0]));
  }

  /** Düzgün ayrılma sözü: aktarıcı bunu alınca son isteği yayınlamaz. */
  veda() {
    this._koy(new Uint8Array([0xE0, 0]));
  }

  /** Kuyruğu boşalana kadar, en çok bu kadar bekler; sonra kapatır. */
  ayril(enCokMs) {
    this.agir = [];
    this.veda();
    const son = simdi() + enCokMs;
    const bak = () => {
      if (this.bitti) return;
      if (this.kuyruk.length === 0 && (!this.ws || this.ws.bufferedAmount === 0) || simdi() >= son) this.kapat('ayrıldı');
      else setTimeout(bak, 10);
    };
    bak();
  }

  _koy(p) {
    if (this.bitti) return;
    this.kuyruk.push(p);
    this._pompa();
  }

  _gonder(p) {
    try {
      this.ws.send(p);
    } catch (e) {
      this.kapat('yazılamadı: ' + e.message);
    }
  }

  /** Önce sıradaki küçük paketler, yuva boşaldıkça dosya parçaları. */
  _pompa() {
    if (this.bitti || !this.kabul || !this.ws || this.ws.readyState !== 1) return;
    const t = this.ws.bufferedAmount;
    if (t === 0 || t < this.sonTampon) this.sonYazma = simdi();
    while (this.kuyruk.length > 0 && !this.bitti) this._gonder(this.kuyruk.shift());
    while (this.agir.length > 0 && !this.bitti && this.ws.bufferedAmount < YUVA) this._gonder(this.agir.shift().p);
    if (this.bitti) return;
    this.sonTampon = this.ws.bufferedAmount;
    if ((this.agir.length > 0 || this.sonTampon > 0) && this.pompaci == null) {
      this.pompaci = setTimeout(() => {
        this.pompaci = null;
        this._pompa();
      }, 25);
    }
  }

  /** Ağa yazılmayı bekleyen bayt. */
  bekleyen() {
    let n = this.ws ? this.ws.bufferedAmount : 0;
    for (const p of this.kuyruk) n += p.length;
    for (const a of this.agir) n += a.p.length;
    return n;
  }

  kapat(neden) {
    if (this.bitti) return;
    this.bitti = true;
    clearTimeout(this.sure);
    clearTimeout(this.pompaci);
    this.kuyruk = [];
    this.agir = [];
    const ws = this.ws;
    if (ws) {
      ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
      try {
        ws.close();
      } catch (e) {
        // zaten kapalı
      }
    }
    this.d.koptu(this, neden);
  }
}

/** Aktarıcıya giden yuva. Denemeler başka bir taşıyıcı koyabilir (aynı arayüz: send, close, bufferedAmount, readyState, on...). */
Mqtt.yuva = adres => new WebSocket(adres, 'mqtt');

// ---------------------------------------------------------------------------------------------- Mesaj

export const NIDA = 'n', SAIM = 's';
export const YAZI = 'y', SES = 's', FOTO = 'f', VIDEO = 'v', OLAY = 'o';
/** Mesajla birlikte giden küçük görüntünün en büyük boyu (bayt). */
export const KAPAK = 14000;
export const PARCA = 24000;
/** Bu boya kadar olan dosya istenmeden, aktarıcıda saklanarak gönderilir: karşı taraf kapalıyken de bekler. */
export const HAZIR = 300000;
/** Bundan eski mesaj karşıya ulaşmamışsa artık yollanmaz. */
const ESKI = 30 * 86400000;
const PENCERE_AZ = 3, PENCERE_ILK = 6, PENCERE_COK = 24, HEDEF_MS = 1500;

function yeniMesaj(id, kim, tur, yazi, zaman) {
  return {id, kim, tur, yazi: yazi == null ? '' : yazi, zaman, ulasti: 0, okundu: 0, acildi: 0, okunuyor: false, sessiz: false, canli: false, onayGitti: false, gizli: false, silindi: 0, dosya: null, kapak: null, okuma: null};
}

function dosyaTel(d) {
  return {i: d.id, u: d.uzanti, h: d.ozet, b: d.boy, p: d.parca, s: d.sure, w: d.dalga};
}

function dosyaKayit(d) {
  const m = dosyaTel(d);
  if (d.burada) m.v = 1;
  if (d.atildi) m.x = 1;
  if (d.yuzde >= 100) m.y = 1;
  return m;
}

function dosyaCoz(j) {
  if (!nesneMi(j)) return null;
  const id = M(j, 'i'), u = M(j, 'u'), h = M(j, 'h'), boy = S(j, 'b'), p = S(j, 'p');
  // Ad doğrudan depo anahtarına girer: yalnızca kendi ürettiğimiz biçim kabul edilir
  if (id == null || !/^[A-Za-z0-9_-]{8,40}$/.test(id) || u == null || !/^[a-z0-9]{2,5}$/.test(u) || h == null || boy <= 0 || boy > 64 << 20 || p !== Math.floor((boy + PARCA - 1) / PARCA)) return null;
  const w = M(j, 'w');
  return {id, uzanti: u, ozet: h, boy, parca: p, sure: S(j, 's'), dalga: w == null ? '' : w, burada: S(j, 'v') === 1, atildi: S(j, 'x') === 1, yuzde: S(j, 'y') === 1 ? 100 : 0};
}

export function dosyaAdi(d) {
  return d.id + '.' + d.uzanti;
}

/** Karşıya giden biçim. */
function mesajTel(m) {
  const j = {i: m.id, t: m.tur, z: m.zaman};
  if (m.yazi !== '') j.y = m.yazi;
  if (m.dosya != null) j.d = dosyaTel(m.dosya);
  if (m.kapak != null) j.c = b64(m.kapak);
  return j;
}

/** Deftere yazılan biçim: yerel bilgiler de içindedir. */
function mesajKayit(m) {
  const j = mesajTel(m);
  j.k = m.kim;
  if (m.ulasti > 0) j.u = m.ulasti;
  if (m.okundu > 0) j.o = m.okundu;
  if (m.acildi > 0) j.a = m.acildi;
  if (m.sessiz) j.q = 1;
  if (m.dosya != null) j.d = dosyaKayit(m.dosya);
  if (m.okuma != null) j.s = dosyaKayit(m.okuma);
  if (m.onayGitti) j.g = 1;
  if (m.gizli) j.n = 1;
  if (m.silindi > 0) {
    j.x = 1;
    j.e = m.silindi;
  }
  return j;
}

function mesajCoz(j, kim) {
  if (!nesneMi(j)) return null;
  const id = M(j, 'i'), t = M(j, 't'), k = M(j, 'k');
  if (id == null || id === '' || id.length > 40 || t == null || t.length !== 1) return null;
  const m = yeniMesaj(id, k != null && k.length === 1 ? k : kim, t, M(j, 'y'), S(j, 'z'));
  m.ulasti = S(j, 'u');
  m.okundu = S(j, 'o');
  m.acildi = S(j, 'a');
  m.sessiz = S(j, 'q') === 1;
  m.dosya = dosyaCoz(j.d);
  m.okuma = dosyaCoz(j.s);
  const c = M(j, 'c');
  if (c != null && c.length <= Math.floor(KAPAK * 4 / 3) + 4) {
    try {
      m.kapak = b64coz(c);
    } catch (e) {
      m.kapak = null;
    }
  }
  return m;
}

/** Temizlenen mesajdan geriye kalan: yazısı, görüntüsü, dosyası yok; yalnız kimliği ve son durumu. */
function izi(m, an) {
  const y = yeniMesaj(m.id, m.kim, m.tur, '', m.zaman);
  y.ulasti = m.ulasti;
  y.okundu = m.okundu;
  y.acildi = m.acildi;
  y.sessiz = m.sessiz;
  y.silindi = an;
  return y;
}

// ---------------------------------------------------------------------------------------------- Konum

/** Arabanın bir anlık yeri ve geride bıraktığı kısa iz: {enlem, boylam, hiz, yon, hata, zaman, yolda, iz:[[enlem, boylam]...]} */
export function konumCoz(j) {
  if (!nesneMi(j) || typeof j.e !== 'number' || typeof j.b !== 'number') return null;
  const en = j.e, bo = j.b;
  if (!(Math.abs(en) <= 90 && Math.abs(bo) <= 180)) return null;
  const iz = [], r = M(j, 'r');
  let oe = Math.round(en * 1e5), ob = Math.round(bo * 1e5);
  if (r != null && r !== '') {
    for (const p of r.split(' ')) {
      const v = p.indexOf(','), a = p.substring(0, v), b = p.substring(v + 1);
      if (v < 0 || !/^[+-]?\d+$/.test(a) || !/^[+-]?\d+$/.test(b)) break;
      oe += parseInt(a, 10);
      ob += parseInt(b, 10);
      iz.unshift([oe / 1e5, ob / 1e5]);
      if (iz.length > 200) break;
    }
  }
  const o = ad => typeof j[ad] === 'number' ? j[ad] : 0;
  return {enlem: en, boylam: bo, hiz: o('h'), yon: o('y'), hata: o('d'), zaman: S(j, 'z'), yolda: S(j, 'm') === 1, iz};
}

export function konumTel(k) {
  let b = '', oe = Math.round(k.enlem * 1e5), ob = Math.round(k.boylam * 1e5);
  for (let i = k.iz.length - 1; i >= 0; i--) {
    const e = Math.round(k.iz[i][0] * 1e5), y = Math.round(k.iz[i][1] * 1e5);
    if (b !== '') b += ' ';
    b += (e - oe) + ',' + (y - ob);
    oe = e;
    ob = y;
  }
  const j = {e: Math.round(k.enlem * 1e6) / 1e6, b: Math.round(k.boylam * 1e6) / 1e6, h: Math.round(k.hiz * 10) / 10, y: Math.round(k.yon), d: Math.round(k.hata), z: k.zaman};
  // Android tarafı e ve b'yi ondalıklı sayı olarak okur; tam sayı da olsa JSON'da sayı olduğu için sorun olmaz
  if (k.yolda) j.m = 1;
  if (b !== '') j.r = b;
  return j;
}

/** İki nokta arası metre; kısa mesafe için yeterli. */
export function uzaklik(e1, b1, e2, b2) {
  const r = Math.PI / 180, x = (b2 - b1) * r * Math.cos((e1 + e2) / 2 * r), y = (e2 - e1) * r;
  return Math.sqrt(x * x + y * y) * 6371000;
}

// ---------------------------------------------------------------------------------------------- Eslesme

async function hmac(k, v) {
  const a = await crypto.subtle.importKey('raw', k, {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', a, v));
}

async function ozetle(v) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', v));
}

/**
 * İlk tanışma. Araç ekrandaki kodla geçici bir yerde bekler, telefon kodu okuyup oraya gelir.
 * İkisi orada kalıcı buluşma yerini ve şifreyi birlikte üretir (ECDH); kod bir daha işe yaramaz.
 * iz: {anahtar(a, ad), bagli(b)}
 */
export class Eslesme {
  constructor(arac, kod, ad, sunucular, iz, gunluk) {
    this.arac = arac;
    this.kod = kod;
    this.ad = ad;
    this.iz = iz;
    this.gunluk = gunluk || (() => {});
    this.ben = arac ? SAIM : NIDA;
    this.karsi = arac ? NIDA : SAIM;
    this.hatlar = sunucular.map(s => ({s, m: null, acik: false}));
    this.bitti = false;
    this.sonKarsi = '';
    this.bagliydi = false;
    this.oldu = false;
    this.sonSoz = null;
    this.sira = Promise.resolve();
    this.saatler = new Set();
  }

  _yap(r) {
    this.sira = this.sira.then(async () => {
      try {
        await r();
      } catch (e) {
        this.gunluk('HATA eşleşme ' + e);
      }
    });
  }

  _sonra(r, ms) {
    const t = setTimeout(() => {
      this.saatler.delete(t);
      this._yap(r);
    }, ms);
    this.saatler.add(t);
  }

  baslat() {
    this._yap(async () => {
      const a = await Kod.turet(this.kod);
      this.kok = 'by/' + a.oda + '/';
      this.gecici = a.sifre;
      this.sifre = await Sifre.kur(a.sifre);
      if (!this.arac) {
        this.cift = await ciftUret();
        this.benimE = b64(new Uint8Array(await crypto.subtle.exportKey('spki', this.cift.publicKey)));
        await this._soyle({e: this.benimE, a: this.ad});
      }
      if (this.bitti) return;
      for (const h of this.hatlar) this._baglan(h);
      this._yokla();
    });
  }

  /** Kod ekranda uzun süre durabilir: ses çıkmayan hattı aktarma noktası kapatmasın. */
  _yokla() {
    this._sonra(() => {
      if (this.bitti) return;
      for (const h of this.hatlar) if (h.acik) h.m.yokla();
      this._yokla();
    }, 20000);
  }

  _baglan(h) {
    if (this.bitti) return;
    const d = {
      baglandi: x => this._yap(() => {
        if (x !== h.m) return;
        h.acik = true;
        this.gunluk('eşleşme: ' + sunucuAdi(h.s) + ' bağlandı');
        x.abone(this.kok + this.karsi + '/a');
        if (this.sonSoz != null) x.yay(this.kok + this.ben + '/a', this.sonSoz, true, true, null);
        this._hal();
      }),
      mesaj: (x, konu, veri) => this._yap(async () => {
        if (x === h.m && veri.length > 0) await this._geldi(veri);
      }),
      alindi: () => {},
      yanit: () => {},
      koptu: (x, neden) => this._yap(() => {
        if (x !== h.m) return;
        this.gunluk('eşleşme: ' + sunucuAdi(h.s) + ' ' + neden);
        h.acik = false;
        h.m = null;
        this._hal();
        this._sonra(() => this._baglan(h), 1200);
      }),
    };
    h.m = new Mqtt(h.s, d);
    h.m.baslat('by' + yeniKimlik(12).replace(/-/g, 'x').replace(/_/g, 'y'), 30, null, null);
  }

  /** Tanışma bitti ya da vazgeçildi: geçici yerde iz bırakılmaz. */
  durdur() {
    this._yap(() => {
      this.bitti = true;
      for (const t of this.saatler) clearTimeout(t);
      this.saatler.clear();
      for (const h of this.hatlar) {
        const m = h.m;
        h.m = null;
        if (m == null) continue;
        if (h.acik) {
          m.yay(this.kok + this.ben + '/a', new Uint8Array(0), true, true, null);
          if (this.arac && this.oldu) m.yay(this.kok + this.karsi + '/a', new Uint8Array(0), true, true, null);
          m.ayril(600);
        } else {
          m.kapat('vazgeçildi');
        }
      }
    });
  }

  _hal() {
    const b = this.hatlar.some(h => h.acik);
    if (b !== this.bagliydi) this.iz.bagli(b);
    this.bagliydi = b;
  }

  async _soyle(j) {
    const k = this.kok + this.ben + '/a';
    this.sonSoz = await this.sifre.kapat(yazici.encode(JSON.stringify(j)), k);
    for (const h of this.hatlar) if (h.acik) h.m.yay(k, this.sonSoz, true, true, null);
  }

  async _geldi(veri) {
    if (this.bitti) return;
    const duz = await this.sifre.ac(veri, this.kok + this.karsi + '/a');
    if (duz == null) return;
    const j = cozJson(duz), e = M(j, 'e');
    // Aynı söz üç noktadan da gelir
    if (e == null || e === this.sonKarsi) return;
    try {
      if (this.arac) {
        const c = await ciftUret();
        const a = await this._kalici(c, e);
        this.sonKarsi = e;
        this.oldu = true;
        await this._soyle({e: b64(new Uint8Array(await crypto.subtle.exportKey('spki', c.publicKey))), y: await izOzeti(e), a: this.ad});
        this.gunluk('eşleşme: telefon geldi');
        this.iz.anahtar(a, bos(M(j, 'a')));
      } else {
        // Eski bir denemeye verilmiş yanıt bizim değildir
        if (await izOzeti(this.benimE) !== M(j, 'y')) return;
        this.sonKarsi = e;
        const a = await this._kalici(this.cift, e);
        this.gunluk('eşleşme: araç yanıt verdi');
        this.iz.anahtar(a, bos(M(j, 'a')));
      }
    } catch (x) {
      this.gunluk('eşleşme sözü geçersiz: ' + x);
    }
  }

  async _kalici(benim, onun) {
    const p = await crypto.subtle.importKey('spki', b64coz(onun), {name: 'ECDH', namedCurve: 'P-256'}, false, []);
    const ortak = new Uint8Array(await crypto.subtle.deriveBits({name: 'ECDH', public: p}, benim.privateKey, 256));
    // Ortak sır, ekrandaki kodu bilmeyenin araya girememesi için geçici anahtarla karıştırılır
    const o = await hmac(this.gecici, ortak);
    return {oda: b64(await hmac(o, yazici.encode('oda'))), sifre: await hmac(o, yazici.encode('sifre'))};
  }
}

function bos(s) {
  return s == null || s.length > 40 ? '' : s;
}

function ciftUret() {
  return crypto.subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
}

async function izOzeti(s) {
  return b64(await ozetle(yazici.encode(s)));
}

// ---------------------------------------------------------------------------------------------- Kopru

/** Süreler (ms). Tarayıcı yalnız açıkken yaşar: kısa canlılık süresi, kapanınca arabanın çabuk öğrenmesi içindir. */
export function ayarWeb() {
  return {canlilikSn: 60, yoklama: 25000, yanit: 10000, tekrar: 20000, enUzunBekleme: 30000, yedekBekleme: 60000, parcaBekle: 1500};
}

export function ayarArac() {
  return {canlilikSn: 30, yoklama: 45000, yanit: 10000, tekrar: 20000, enUzunBekleme: 30000, yedekBekleme: 60000, parcaBekle: 1500};
}

/** Bir hattan istenip daha gelmemiş parçalar. */
class Istek {
  constructor() {
    this.bekleyen = new Set();
    this.pencere = PENCERE_ILK;
    this.sayi = 0;
    /** Son parçanın ya da isteğin anı; ceza bitene kadar bu hattan istenmez. */
    this.son = 0;
    this.ceza = 0;
    /** İki parça arası, ortalama ms. */
    this.ara = 0;
  }

  geldi(z) {
    const g = Math.max(1, z - this.son);
    this.son = z;
    this.ara = this.sayi++ === 0 ? g : this.ara * 0.8 + g * 0.2;
    if (this.sayi >= 4) this.pencere = Math.max(PENCERE_AZ, Math.min(PENCERE_COK, Math.round(HEDEF_MS / this.ara)));
  }

  /** Yavaş hattın parçası kayboldu sanılmasın: beklenen sürenin dört katı tanınır. */
  sabir(taban) {
    return this.sayi === 0 ? taban * 5 : Math.max(taban * 2, Math.min(15000, Math.floor(this.ara * 4)));
  }
}

/**
 * Telefonla araç arasındaki köprü. Üç aktarma noktasına birden bağlanır, mesajı hepsine bırakır.
 * Karşı taraf aldığını bildirene kadar mesaj saklanır ve yeniden gönderilir; iki kez gelen bir kez görünür.
 * Bütün durum tek bir sırada değişir (Java'daki tek iş parçacığının karşılığı).
 *
 * iz: {mesajlar(), geldi(m), konum(k), hal(), dosya(m, d), veriGeldi(), raporIstendi(), rapor(s)}
 * depo: {oku(), yaz(kayit), sil(id), topla(kayitlar), konumYaz(j), dosyaYaz(ad, v), dosyaOku(ad), dosyaSil(ad), dosyalar(),
 *        parcaYaz(id, no, v), parcalar(id), parcaSil(id)}
 */
export class Kopru {
  constructor(arac, a, sifre, depo, sunucular, ayar, iz, gunluk) {
    this.arac = arac;
    this.ben = arac ? SAIM : NIDA;
    this.karsi = arac ? NIDA : SAIM;
    this.kok = 'by/' + a.oda + '/';
    this.oturum = yeniKimlik(9);
    this.sifre = sifre;
    this.depo = depo;
    this.ayar = ayar;
    this.iz = iz;
    this.gunluk = gunluk || (() => {});
    this.hatlar = sunucular.map((s, sira) => ({
      s, sira, m: null, acik: false, karsiAcik: false, karsiOturum: '', hata: 0, sonVeri: 0, yeniden: null,
      /** Aktarıcının almasını beklediğimiz yayınlar ve en eskisinin ne zamandır beklediği. */
      onay: new Map(), onayBekler: 0, yollandi: new Map(),
      /** Hat kapalıyken silinmesi gerekenler: açılınca silinir. */
      silinecek: new Set(), neden: '',
    }));
    this.liste = [];
    /** Temizlenmiş mesajların izleri: yeniden gelirlerse ekrana çıkmazlar. */
    this.izler = new Map();
    this.alimlar = new Map();
    /** Karşının istediği büyük dosyaların giden parçaları: yüzde bundan çıkar. */
    this.giden = new Map();
    /** Mesajından önce gelen parçalar ve seslendirmeler. */
    this.erken = new Map();
    this.erkenOkuma = new Map();
    this.gorunen = [];
    this.sonKonum = null;
    this._karsiVar = this._bagli = this.izliyor = this.karsiIzliyor = this._karsiAyrildi = false;
    this.konumAcikmi = this._karsiKonumAcik = this._agVar = true;
    this._yolda = this._karsiYolda = this._uyku = this._karsiUyku = false;
    this.ad = '';
    this._karsiAdi = '';
    this._karsiSon = 0;
    this.basladi = this.bitti = this.birKez = false;
    this.nobetci = null;
    this.nobetAni = 0;
    this.konumYazildi = 0;
    this.raporZ = 0;
    this.sira = Promise.resolve();
    this.yoklayici = null;
    this.sonSoz = null;
  }

  /** Defteri okur, son isteği hazırlar. */
  static async kur(arac, a, depo, sunucular, ayar, iz, gunluk) {
    const k = new Kopru(arac, a, await Sifre.kur(a.sifre), depo, sunucular, ayar, iz, gunluk);
    const d = await depo.oku();
    const z = simdi();
    for (const j of d.kayitlar || []) {
      const x = mesajCoz(j, NIDA);
      if (x == null) continue;
      x.onayGitti = S(j, 'g') === 1;
      if (S(j, 'x') === 1) {
        x.silindi = S(j, 'e');
        // Karşı taraf bir mesajı en çok 30 gün yeniden yollar; temizlenenin izi ondan biraz uzun durur
        if (x.silindi > 0 && z - x.silindi <= 40 * 86400000 && k.izler.size < 3000) k.izler.set(x.id, x);
        continue;
      }
      x.gizli = S(j, 'n') === 1;
      k.liste.push(x);
    }
    if (k.liste.length > 800) k.liste = k.liste.slice(k.liste.length - 800);
    await k._supur();
    k.gorunen = k._gorunur();
    k.sonKonum = konumCoz(d.konum);
    k._karsiSon = k.sonKonum == null ? 0 : k.sonKonum.zaman;
    const konu = k.kok + k.ben + '/d';
    k.sonSoz = await k._kapat({d: 0, o: k.oturum}, konu);
    return k;
  }

  // ------------------------------------------------------------------ dışarıdan

  baslat() {
    this._yap(async () => {
      if (this.basladi) return;
      this.basladi = true;
      for (const m of this.liste) if (m.kim === this.karsi) await this._yarimDosya(m);
      for (const h of this.hatlar) this._baglan(h);
      await this._nobet();
      this.yoklayici = setInterval(() => this.yokla(), this.ayar.yoklama);
    });
  }

  /** Bilerek kapanır: karşı taraf hemen öğrenir. Söz bittiğinde çözülür (en çok bir saniye). */
  durdur() {
    return new Promise(tamam => {
      const son = setTimeout(tamam, 1000);
      this.sira = this.sira.then(async () => {
        if (this.bitti) return;
        this.bitti = true;
        clearInterval(this.yoklayici);
        clearTimeout(this.nobetci);
        clearTimeout(this.gidenSure);
        this.gidenSon = null;
        for (const h of this.hatlar) {
          clearTimeout(h.yeniden);
          const m = h.m;
          if (m == null) continue;
          h.m = null;
          if (h.acik) {
            const k = this.kok + this.ben + '/d';
            try {
              m.yay(k, await this._kapat({d: 0, o: this.oturum, p: 1, z: simdi()}, k), true, true, null);
            } catch (e) {
              // yine de ayrılır
            }
            m.ayril(600);
          } else {
            m.kapat('durduruldu');
          }
        }
        clearTimeout(son);
        setTimeout(tamam, 50);
      });
    });
  }

  /**
   * Sayfa arka plana giderken, beklemeye vakit yokken: önceden şifrelenmiş "bilerek çıktım" sözü hemen yazılır.
   * Tarayıcı sayfayı uyutursa araba telefonun gittiğini canlılık süresini beklemeden öğrenir.
   */
  hemenAyril() {
    if (this.bitti) return;
    this.bitti = true;
    clearInterval(this.yoklayici);
    clearTimeout(this.nobetci);
    clearTimeout(this.gidenSure);
    this.gidenSon = null;
    for (const h of this.hatlar) {
      clearTimeout(h.yeniden);
      const m = h.m;
      h.m = null;
      if (m == null) continue;
      if (h.acik && this.vedaSozu != null) {
        m.yay(this.kok + this.ben + '/d', this.vedaSozu, true, true, null);
        m.ayril(400);
      } else {
        m.kapat('durduruldu');
      }
    }
  }

  bul(id) {
    return this.gorunen.find(m => m.id === id) || null;
  }

  /** Aktarıcıya bağlı mıyız. */
  bagli() {
    return this._bagli;
  }

  /** Karşı taraf şu an açık mı. */
  karsiVar() {
    return this._karsiVar;
  }

  /** Karşı tarafın kendine verdiği ad; henüz bilinmiyorsa boş. */
  karsiAdi() {
    return this._karsiAdi;
  }

  karsiYolda() {
    return this._karsiYolda;
  }

  karsiUyku() {
    return this._karsiUyku;
  }

  karsiKonumAcik() {
    return this._karsiKonumAcik;
  }

  karsiAyrildi() {
    return this._karsiAyrildi;
  }

  /** Karşıdan son haber (bu cihazın saati). */
  karsiSon() {
    return this._karsiSon;
  }

  /** Araçta: Nida şu an haritaya bakıyor mu. */
  izleniyor() {
    return this._karsiVar && this.karsiIzliyor;
  }

  agVar() {
    return this._agVar;
  }

  yaz(metin) {
    const m = yeniMesaj(yeniKimlik(12), this.ben, YAZI, metin, simdi());
    this._yap(async () => {
      this._sonaEkle(m);
      await this._yolla(m);
    });
    return m;
  }

  /** Yalnız bu cihazda görünen satır: yola çıktı, park etti. */
  olay(metin, zaman) {
    const m = yeniMesaj(yeniKimlik(12), OLAY, OLAY, metin, zaman);
    this._yap(() => this._sonaEkle(m));
  }

  /** Ses kaydı, fotoğraf ya da video. veri: Uint8Array. kapak: görüntünün küçük hâli (jpg, en çok 14 KB). Olmazsa null. */
  async dosyaYolla(tur, veri, uzanti, yazi, sure, dalga, kapak) {
    const d = await this._sahiplen(veri, uzanti, sure, dalga);
    if (d == null) return null;
    const m = yeniMesaj(yeniKimlik(12), this.ben, tur, yazi, simdi());
    m.dosya = d;
    if (kapak != null && kapak.length <= KAPAK) m.kapak = kapak;
    this._yap(async () => {
      this._sonaEkle(m);
      await this._yolla(m);
    });
    return m;
  }

  /** Karşıdan gelen şu an sesli okunuyor. */
  okunuyor(id) {
    this._yap(async () => {
      const m = this._ara(id);
      if (m == null || m.kim !== this.karsi || m.okundu > 0 || m.okunuyor) return;
      m.okunuyor = true;
      await this._onayla(m);
      this._degisti();
    });
  }

  /** Karşıdan gelen okundu ya da dinlendi. Sessiz: okunmadı, yalnızca ekranda gösterildi. */
  okundu(id, sessiz) {
    this._isaret(id, false, !!sessiz);
  }

  /** Karşıdan gelen görüntü açıldı. */
  acildi(id) {
    this._isaret(id, true, false);
  }

  _isaret(id, ac, sessiz) {
    this._yap(async () => {
      const m = this._ara(id);
      if (m == null || m.kim !== this.karsi || (ac ? m.acildi : m.okundu) > 0) return;
      if (ac) {
        m.acildi = simdi();
      } else {
        m.okundu = simdi();
        m.okunuyor = false;
        m.sessiz = sessiz;
      }
      await this._onayla(m);
      this._degisti();
    });
  }

  /** Karşı tarafta görünecek adımız. */
  adim(s) {
    this._yap(async () => {
      if (this.ad === s) return;
      this.ad = s;
      for (const h of this.hatlar) await this._varimDe(h);
    });
  }

  /** Araçta: araba yürüdü ya da durdu. */
  yolda(b) {
    this._yap(async () => {
      if (this._yolda === b) return;
      this._yolda = b;
      for (const h of this.hatlar) await this._varimDe(h);
    });
  }

  /** Araçta: ekran kapandı, araba duruyor. */
  uyku(b) {
    this._yap(async () => {
      if (this._uyku === b) return;
      this._uyku = b;
      for (const h of this.hatlar) await this._varimDe(h);
    });
  }

  /** Yalnız bu cihazda görünen bir satırı kaldırır. */
  sil(id) {
    this._yap(() => {
      const m = this._ara(id);
      if (m == null || m.tur !== OLAY) return;
      this.liste.splice(this.liste.indexOf(m), 1);
      this.depo.sil(id);
      this._degisti();
    });
  }

  /**
   * Sohbeti temizler: verilen satırlar dosyalarıyla birlikte bu cihazdan silinir, karşı tarafınki durur. Sonradan gelenler kalır.
   * Yolda olan kendi mesajımız ekrandan kalkar ama kaybolmaz, ulaşınca silinir. Gelenin izi durur: aktarıcıda bekleyen kopyası
   * yeniden gelirse ekrana çıkmaz.
   */
  temizle(neler) {
    const silinecek = new Set(neler.map(m => m.id));
    this._yap(async () => {
      const z = simdi(), kalan = [], silinen = [], duyur = [];
      for (const m of this.liste) {
        if (!silinecek.has(m.id)) {
          kalan.push(m);
        } else if (this._gidiyor(m)) {
          m.gizli = true;
          kalan.push(m);
        } else {
          silinen.push(m);
        }
      }
      this.liste = kalan;
      // Ekran hemen boşalır, dosya işi ardından gelir
      this._degisti();
      for (const m of silinen) {
        // Okunmadan temizlendi: karşı taraf ekranda gösterildiğini bilir. Yarım kalan dosya artık istenmez
        const haber = !m.onayGitti || m.okundu === 0 || m.dosya != null && !m.dosya.burada && !m.dosya.atildi;
        this._dosyalariSil(m);
        if (m.kim !== this.karsi) continue;
        const y = izi(m, z);
        if (y.okundu === 0) {
          y.okundu = z;
          y.sessiz = true;
        }
        y.onayGitti = !haber;
        this.izler.set(y.id, y);
        if (haber) duyur.push(y);
      }
      // Defter baştan yazılır: silinenlerin yazısı depoda da kalmaz
      this._topla();
      for (const y of duyur) for (const h of this.hatlar) await this._onayYay(h, y);
    });
  }

  /** Araçta: konum paylaşımı. Kapanınca aktarıcıda saklı son yer de silinir. */
  konumAcik(b) {
    this._yap(async () => {
      if (this.konumAcikmi === b) return;
      this.konumAcikmi = b;
      for (const h of this.hatlar) await this._varimDe(h);
      if (!b) this._konuSil(this.kok + this.ben + '/k');
    });
  }

  /** Telefonda: harita ekranda. Araç bunu görünce konumu sık yollar. */
  izle(b) {
    this._yap(async () => {
      if (this.izliyor === b) return;
      this.izliyor = b;
      for (const h of this.hatlar) {
        await this._varimDe(h);
        if (!h.acik) continue;
        if (b) h.m.abone(this.kok + this.karsi + '/k');
        else h.m.birak(this.kok + this.karsi + '/k');
      }
    });
  }

  /** Araçta: arabanın yeri. */
  konumYolla(k) {
    this._yap(async () => {
      this.sonKonum = k;
      for (const h of this.hatlar) await this._konumYay(h);
      this._konumSakla(k);
    });
  }

  /** Ağ geldi, gitti ya da değişti: eski bağlantılar beklenmeden bırakılır, yenisi hemen kurulur. */
  agDegisti(varmi) {
    this._yap(() => {
      this.gunluk(varmi ? 'ağ değişti' : 'ağ yok');
      this._agVar = varmi;
      for (const h of this.hatlar) {
        h.hata = 0;
        const m = h.m;
        if (m != null) m.kapat(varmi ? 'ağ değişti' : 'ağ yok');
        else this._baglan(h);
      }
    });
  }

  /** Araçtan kaydını ister. */
  raporIste() {
    this._raporYay('');
  }

  /** İstenen kaydı yollar; mesajların yazısı kayıtta yoktur. */
  raporYolla(s) {
    this._raporYay(s.length > 20000 ? s.substring(s.length - 20000) : s);
  }

  _raporYay(s) {
    this._yap(async () => {
      const k = this.kok + this.ben + '/r';
      const v = await this._kapat({z: simdi(), r: s}, k);
      for (const h of this.hatlar) if (h.acik) this._yay(h, k, v, true, false, null);
    });
  }

  /** Hatlar gerçekten yaşıyor mu: sayfa yeniden öne gelince ve düzenli aralıkla çağrılır. */
  yokla() {
    this._yap(() => {
      if (!this.basladi) return;
      for (const h of this.hatlar) {
        if (h.acik) {
          const m = h.m, z = simdi();
          m.yokla();
          setTimeout(() => this._yap(() => {
            if (h.m === m && h.acik && h.sonVeri < z) m.kapat('yanıt vermiyor');
          }), this.ayar.yanit);
        } else if (h.m == null) {
          this._baglan(h);
        }
      }
    });
  }

  /** Sorun bildirirken gönderilecek kısa durum. */
  durum() {
    let b = '';
    for (const h of this.hatlar) b += sunucuAdi(h.s) + ': ' + (h.acik ? 'bağlı' : 'deniyor (' + h.neden + ')') + (h.karsiAcik ? ', karşı taraf burada' : '') + '\n';
    return b + 'karşı taraf: ' + (this._karsiVar ? 'açık' : 'kapalı');
  }

  /** Bir dosyanın baytları; bu cihazda yoksa null. */
  dosyaOku(d) {
    return this.depo.dosyaOku(dosyaAdi(d));
  }

  // ------------------------------------------------------------------ sıra

  _yap(r) {
    this.sira = this.sira.then(async () => {
      if (this.bitti) return;
      const t = simdi();
      try {
        await r();
      } catch (e) {
        this.gunluk('HATA ' + (e && e.stack ? e.stack.split('\n').slice(0, 2).join(' ') : e));
      }
      // Sıradaki işler birbirini bekler: uzun süren biri hepsini geciktirir, hangisi olduğu günlükte görünsün
      if (simdi() - t > 2000) this.gunluk('yavaş iş ' + (simdi() - t) + ' ms: ' + String(r).replace(/\s+/g, ' ').substring(0, 90));
    });
  }

  _degisti() {
    this.gorunen = this._gorunur();
    this.iz.mesajlar();
  }

  _gorunur() {
    return this.liste.filter(m => !m.gizli);
  }

  /** Kendi mesajımız daha karşıya ulaşmadı ya da dosyasının tamamı gitmedi. Bir aydan eskisi artık yollanmaz. */
  _gidiyor(m) {
    if (m.kim !== this.ben || simdi() - m.zaman > ESKI) return false;
    return m.ulasti === 0 || m.okundu === 0 && (m.okuma != null || m.dosya != null && m.dosya.burada && m.dosya.yuzde < 100);
  }

  /** Temizlenen sohbetten yolda kalan da ulaştı ya da artık yollanmıyor. */
  _gizliyiSil(m) {
    this._dosyalariSil(m);
    const i = this.liste.indexOf(m);
    if (i >= 0) this.liste.splice(i, 1);
    this._topla();
  }

  /** Satırın dosyaları gider; inmekte olan varsa bırakılır. */
  _dosyalariSil(m) {
    for (const d of [m.dosya, m.okuma]) {
      if (d == null) continue;
      this.alimlar.delete(d.id);
      this.giden.delete(d.id);
      this.depo.dosyaSil(dosyaAdi(d));
      this.depo.parcaSil(d.id);
    }
  }

  _ara(id) {
    for (let i = this.liste.length - 1; i >= 0; i--) if (this.liste[i].id === id) return this.liste[i];
    return null;
  }

  _sonaEkle(m) {
    // Kapalıyken biriken mesajlar karışık sırada gelebilir: aynı kişinin ardışık satırları yazılış sırasına konur
    let i = this.liste.length;
    while (i > 0 && this.liste[i - 1].kim === m.kim && m.kim === this.karsi && this.liste[i - 1].zaman > m.zaman) i--;
    this.liste.splice(i, 0, m);
    if (i === this.liste.length - 1) this._kaydet(m);
    else this._topla();
    this._degisti();
  }

  _kaydet(m) {
    this.depo.yaz(mesajKayit(m), this.liste.indexOf(m));
  }

  _topla() {
    const l = [];
    for (const m of this.izler.values()) l.push(mesajKayit(m));
    for (const m of this.liste) l.push(mesajKayit(m));
    this.depo.topla(l);
  }

  /** Artık hiçbir satıra ait olmayan dosyalar ve eskimiş seslendirmeler silinir. */
  async _supur() {
    const z = simdi();
    let dolu = 0, degisti = false;
    for (const m of [...this.liste]) {
      if (m.gizli && !this._gidiyor(m)) {
        this._dosyalariSil(m);
        this.liste.splice(this.liste.indexOf(m), 1);
        degisti = true;
      }
    }
    // Yer dolduysa eski görüntüler ve sesler silinir; yazışmada satırı ve küçük hâli kalır. Karşıya ulaşmamış olana dokunulmaz
    for (let i = this.liste.length - 1; i >= 0; i--) {
      const m = this.liste[i], d = m.dosya;
      if (d == null || !d.burada) continue;
      dolu += d.boy;
      if (dolu <= Kopru.yer || m.kim === this.ben && d.yuzde < 100 && m.okundu === 0) continue;
      this.depo.dosyaSil(dosyaAdi(d));
      dolu -= d.boy;
      d.burada = false;
      d.atildi = true;
      degisti = true;
    }
    const varOlan = new Set();
    for (let i = 0; i < this.liste.length; i++) {
      const m = this.liste[i];
      if (m.okuma != null && (z - m.zaman > 3 * 86400000 || i < this.liste.length - 60)) {
        m.okuma = null;
        degisti = true;
      }
      if (m.dosya != null) varOlan.add(dosyaAdi(m.dosya));
      if (m.okuma != null) varOlan.add(dosyaAdi(m.okuma));
    }
    if (degisti) this._topla();
    let l = [];
    try {
      l = await this.depo.dosyalar();
    } catch (e) {
      return;
    }
    for (const f of l) if (/^[A-Za-z0-9_-]{16}\.[a-z0-9]{2,5}$/.test(f.ad) && !varOlan.has(f.ad) && z - f.zaman > 86400000) this.depo.dosyaSil(f.ad);
  }

  _kapat(j, konu) {
    return this.sifre.kapat(yazici.encode(JSON.stringify(j)), konu);
  }

  // ------------------------------------------------------------------ hatlar

  _baglan(h) {
    clearTimeout(h.yeniden);
    h.yeniden = null;
    if (h.m != null || this.bitti) return;
    const is = (x, r) => this._yap(async () => {
      if (x === h.m) await r();
    });
    h.m = new Mqtt(h.s, {
      baglandi: x => is(x, () => this._acildiHat(h)),
      mesaj: (x, konu, veri, saklanan) => {
        this.iz.veriGeldi();
        is(x, () => {
          h.sonVeri = simdi();
          return this._gelen(h, konu, veri, saklanan);
        });
      },
      alindi: (x, no) => is(x, () => {
        h.sonVeri = simdi();
        h.onayBekler = h.sonVeri;
        const r = h.onay.get(no);
        h.onay.delete(no);
        if (r) return r();
      }),
      yanit: x => is(x, () => {
        h.sonVeri = simdi();
      }),
      koptu: (x, n) => is(x, () => this._kapandiHat(h, n)),
    });
    h.m.baslat('by' + yeniKimlik(12).replace(/-/g, 'x').replace(/_/g, 'y'), this.ayar.canlilikSn, this.kok + this.ben + '/d', this.sonSoz);
  }

  _yay(h, konu, veri, kesin, sakla, alininca, etiket) {
    if (!h.acik) return;
    const no = h.m.yay(konu, veri, kesin, sakla, etiket == null ? null : etiket);
    if (!kesin) return;
    if (h.onay.size === 0) {
      h.onayBekler = simdi();
      this._nobetKur(1000);
    }
    h.onay.set(no, alininca);
  }

  async _acildiHat(h) {
    h.acik = true;
    h.hata = 0;
    h.sonVeri = h.onayBekler = simdi();
    h.karsiAcik = false;
    h.karsiOturum = '';
    h.onay.clear();
    h.yollandi.clear();
    this.gunluk(sunucuAdi(h.s) + ' bağlandı');
    if (this.arac) {
      h.m.abone(this.kok + this.karsi + '/#', this.kok + this.ben + '/d');
    } else {
      // Konum sık gelir: yalnızca harita ekrandayken istenir
      const k = this.kok + this.karsi + '/';
      h.m.abone(k + 'd', k + 'm/#', k + 'o/#', k + 'p/#', k + 'i/#', k + 'r', this.kok + this.ben + '/d');
      if (this.izliyor || this.birKez) h.m.abone(k + 'k');
    }
    for (const k of h.silinecek) this._yay(h, k, new Uint8Array(0), true, true, null);
    h.silinecek.clear();
    await this._varimDe(h);
    for (const m of [...this.liste]) {
      if (m.kim === this.ben && m.ulasti === 0) await this._yolla1(h, m);
      else if (m.kim === this.ben && m.okuma != null && m.okundu === 0) await this._okumaYay(h, m);
      if (m.kim === this.karsi && !m.onayGitti) await this._onayYay(h, m);
    }
    for (const m of [...this.izler.values()]) if (!m.onayGitti) await this._onayYay(h, m);
    if (this.arac && this.konumAcikmi) await this._konumYay(h);
    this._halBak();
  }

  _kapandiHat(h, neden) {
    const vardi = h.acik;
    h.acik = h.karsiAcik = false;
    for (const a of this.alimlar.values()) a.istek.delete(h);
    h.m = null;
    h.neden = neden;
    if (vardi || h.hata < 3) this.gunluk(sunucuAdi(h.s) + ' koptu: ' + neden);
    if (this.bitti) return;
    const baska = this.hatlar.some(x => x.acik);
    let b;
    if (vardi) {
      b = 300;
    } else {
      // Nokta kapalı olabilir: giderek seyrek denenir
      b = Math.min(baska ? this.ayar.yedekBekleme : this.ayar.enUzunBekleme, 1000 * Math.pow(2, Math.min(9, Math.floor(h.hata / 2))));
      h.hata++;
    }
    // "Ağ yok" deniyorsa boşuna denenmez; yine de arada bakılır, yanlış söylüyor olabilir
    if (!this._agVar) b = Math.max(b, this.ayar.enUzunBekleme);
    h.yeniden = setTimeout(() => this._yap(() => this._baglan(h)), b + Math.floor(Math.random() * 200));
    this._halBak();
  }

  _halBak() {
    let b = false, k = false;
    for (const h of this.hatlar) {
      b = b || h.acik;
      k = k || h.acik && h.karsiAcik;
    }
    const geldi = k && !this._karsiVar, gitti = !k && this._karsiVar && b, fark = b !== this._bagli || k !== this._karsiVar;
    this._bagli = b;
    this._karsiVar = k;
    if (k) this._karsiSon = simdi();
    if (geldi) this._bekleyenler(10000);
    if (gitti && !this.arac && !this.izliyor) {
      // Araba kapandı: aktarıcıda saklı son yerini bir kez alıp yeniden susarız
      this.birKez = true;
      for (const h of this.hatlar) if (h.acik) h.m.abone(this.kok + this.karsi + '/k');
    }
    if (fark) this.iz.hal();
  }

  async _varimDe(h) {
    if (!h.acik) return;
    const k = this.kok + this.ben + '/d';
    const j = {d: 1, o: this.oturum, z: simdi(), a: this.ad};
    if (this.izliyor) j.i = 1;
    if (!this.konumAcikmi) j.l = 0;
    if (this._yolda) j.m = 1;
    if (this._uyku) j.u = 1;
    const v = await this._kapat(j, k);
    // Arka plana giderken beklemeden yazılabilsin diye çıkış sözü de hazır tutulur
    this.vedaSozu = await this._kapat({d: 0, o: this.oturum, p: 1, z: simdi()}, k);
    this._yay(h, k, v, true, true, null);
  }

  async _konumYay(h) {
    const k = this.sonKonum;
    if (k == null || !h.acik) return;
    const konu = this.kok + this.ben + '/k';
    this._yay(h, konu, await this._kapat(konumTel(k), konu), false, true, null);
  }

  /** Eksik parçalar, onaylanmamış mesajlar, sessizce ölen hatlar. İş varken saniyede bir, yokken seyrek. */
  async _nobet() {
    try {
      const z = simdi();
      for (const h of this.hatlar) if (h.acik && h.onay.size > 0 && (z - Math.max(h.m.sonYazma, Math.max(h.onayBekler, h.sonVeri)) > this.ayar.yanit || z - h.onayBekler > 3 * this.ayar.yanit)) h.m.kapat('onay gelmiyor');
      for (const a of [...this.alimlar.values()]) await this._eksikIste(a);
      if (this._karsiVar) await this._bekleyenler(this.ayar.tekrar);
    } finally {
      let is = this.alimlar.size > 0 || this.arac || this.izliyor;
      for (const h of this.hatlar) is = is || h.acik && h.onay.size > 0;
      for (let i = this.liste.length - 1; i >= Math.max(0, this.liste.length - 20) && !is; i--) is = this.liste[i].kim === this.ben && this.liste[i].ulasti === 0;
      this.nobetci = null;
      this._nobetKur(is ? 1000 : 15000);
    }
  }

  _nobetKur(ms) {
    if (this.bitti || this.nobetci != null && this.nobetAni - simdi() <= ms) return;
    clearTimeout(this.nobetci);
    this.nobetAni = simdi() + ms;
    this.nobetci = setTimeout(() => this._yap(() => {
      this.nobetci = null;
      return this._nobet();
    }), ms);
  }

  // ------------------------------------------------------------------ giden

  async _yolla(m) {
    for (const h of this.hatlar) await this._yolla1(h, m);
  }

  async _yolla1(h, m) {
    if (!h.acik) return;
    h.yollandi.set(m.id, simdi());
    const k = this.kok + this.ben + '/m/' + m.id;
    this._yay(h, k, await this._kapat(mesajTel(m), k), true, true, null);
    if (m.dosya != null && m.dosya.boy <= HAZIR) await this._parcalar(h, m.dosya);
    if (m.okuma != null) await this._okumaYay(h, m);
  }

  async _bekleyenler(ara) {
    const z = simdi();
    for (const m of [...this.liste]) {
      if (m.kim !== this.ben || m.ulasti > 0 || z - m.zaman > ESKI) continue;
      for (const h of this.hatlar) {
        const s = h.yollandi.get(m.id);
        if (h.acik && h.karsiAcik && (s == null || z - s > ara)) await this._yolla1(h, m);
      }
    }
  }

  async _okumaYay(h, m) {
    if (!h.acik || m.okuma == null) return;
    const k = this.kok + this.ben + '/s/' + m.id;
    this._yay(h, k, await this._kapat(dosyaTel(m.okuma), k), true, true, null);
    await this._parcalar(h, m.okuma);
  }

  /** Üç hat üç ayrı yerden başlar: hepsi birden bir kopyayı tamamlar, sonra her birinde tam kopya kalır. */
  async _parcalar(h, d) {
    const v = await this.depo.dosyaOku(dosyaAdi(d));
    if (v == null) return;
    const b = Math.floor(d.parca * h.sira / this.hatlar.length);
    for (let i = 0; i < d.parca; i++) await this._parca(h, d, (b + i) % d.parca, true, v);
  }

  async _parca(h, d, i, sakla, veri) {
    const v = veri || await this.depo.dosyaOku(dosyaAdi(d));
    if (v == null || !h.acik) return;
    const p = v.subarray(i * PARCA, Math.min(d.boy, (i + 1) * PARCA));
    const k = this.kok + this.ben + '/p/' + d.id + '/' + i;
    this._yay(h, k, await this.sifre.kapat(p, k), true, sakla, null, d.id);
  }

  /** Karşı tarafa işi biten saklı yayını aktarıcıdan siler. */
  _konuSil(konu) {
    for (const h of this.hatlar) {
      if (h.acik) this._yay(h, konu, new Uint8Array(0), true, true, null);
      else if (h.silinecek.size < 500) h.silinecek.add(konu);
    }
  }

  _dosyaSil(d) {
    this.giden.delete(d.id);
    // Karşıda tamam: kuyrukta kalan kopyalar boşuna gitmesin
    for (const h of this.hatlar) if (h.acik) for (const no of h.m.iptal(d.id)) h.onay.delete(no);
    if (d.boy <= HAZIR) for (let i = 0; i < d.parca; i++) this._konuSil(this.kok + this.ben + '/p/' + d.id + '/' + i);
  }

  async _onayla(m) {
    m.onayGitti = false;
    this._kaydet(m);
    for (const h of this.hatlar) await this._onayYay(h, m);
  }

  async _onayYay(h, m) {
    if (!h.acik) return;
    const u = m.ulasti, o = m.okundu, a = m.acildi, s = m.okunuyor, f = tamam(m);
    const k = this.kok + this.ben + '/o/' + m.id;
    const j = {u};
    if (o > 0) j.o = o;
    if (a > 0) j.a = a;
    if (f) j.f = 1;
    if (s) j.b = 1;
    if (m.sessiz) j.s = 1;
    this._yay(h, k, await this._kapat(j, k), true, true, () => {
      if (m.onayGitti || s || m.okundu !== o || m.acildi !== a || tamam(m) !== f) return;
      m.onayGitti = true;
      // O arada temizlenmişse eski hâli deftere geri yazılmaz
      if (this._ara(m.id) === m) this._kaydet(m);
      else if (this.izler.get(m.id) === m) this.depo.yaz(mesajKayit(m), -1);
    });
  }

  async _sahiplen(veri, uzanti, sure, dalga) {
    const n = veri.length;
    if (n <= 0 || n > 64 << 20) return null;
    const id = yeniKimlik(12), h = b64(await ozetle(veri));
    const d = {id, uzanti, ozet: h, boy: n, parca: Math.floor((n + PARCA - 1) / PARCA), sure: sure | 0, dalga: dalga == null ? '' : dalga, burada: false, atildi: false, yuzde: 0};
    try {
      await this.depo.dosyaYaz(dosyaAdi(d), veri);
    } catch (e) {
      this.gunluk('dosya saklanamadı: ' + e);
      return null;
    }
    d.burada = true;
    return d;
  }

  // ------------------------------------------------------------------ gelen

  async _gelen(h, konu, veri, saklanan) {
    if (!konu.startsWith(this.kok) || veri.length === 0) return;
    const r = konu.substring(this.kok.length);
    if (r.length < 3 || r[1] !== '/') return;
    const kim = r[0], tur = r[2], ek = r.length > 4 ? r.substring(4) : '';
    const duz = await this.sifre.ac(veri, konu);
    if (duz == null) {
      this.gunluk('açılamayan yayın atlandı');
      return;
    }
    if (kim === this.karsi && tur === 'p') {
      await this._parcaGeldi(h, ek, duz);
      return;
    }
    const j = cozJson(duz);
    if (j === undefined) {
      this.gunluk('okunamayan yayın atlandı');
      return;
    }
    if (kim === this.ben) {
      // Eski bağlantımızın son isteği yenisinin üstüne yazdıysa burada olduğumuz yeniden söylenir
      if (tur === 'd' && S(j, 'd') === 0) await this._varimDe(h);
      return;
    }
    if (kim !== this.karsi) return;
    switch (tur) {
      case 'd':
        this._varlik(h, j);
        break;
      case 'k':
        this._konumGeldi(konumCoz(j));
        break;
      case 'm':
        await this._mesajGeldi(j, !saklanan);
        break;
      case 'o':
        await this._onayGeldi(konu, ek, j);
        break;
      case 's':
        await this._okumaGeldi(ek, dosyaCoz(j));
        break;
      case 'i':
        await this._istekGeldi(h, ek, j);
        break;
      case 'r':
        this._raporGeldi(j);
        break;
      default:
        break;
    }
  }

  _varlik(h, j) {
    const o = M(j, 'o');
    if (o == null) return;
    if (S(j, 'd') === 1) {
      const i = S(j, 'i') === 1, l = !(nesneMi(j) && typeof j.l === 'number'), y = S(j, 'm') === 1, u = S(j, 'u') === 1, a = M(j, 'a');
      const f = i !== this.karsiIzliyor || l !== this._karsiKonumAcik || y !== this._karsiYolda || u !== this._karsiUyku || a != null && a !== this._karsiAdi;
      this._karsiKonumAcik = l;
      this._karsiYolda = y;
      this._karsiUyku = u;
      if (a != null && a !== '' && a.length <= 40) this._karsiAdi = a;
      h.karsiAcik = true;
      h.karsiOturum = o;
      this.karsiIzliyor = i;
      this._karsiAyrildi = false;
      this._karsiSon = simdi();
      this._halBak();
      if (f) this.iz.hal();
    } else if (h.karsiOturum === '' || h.karsiOturum === o) {
      h.karsiAcik = false;
      if (S(j, 'p') === 1) this._karsiAyrildi = true;
      this._halBak();
    }
  }

  /** Üç hattan üç kez gelir, bir kez işlenir. */
  _raporGeldi(j) {
    const z = S(j, 'z');
    if (z === 0 || z === this.raporZ) return;
    this.raporZ = z;
    if (this.arac) {
      if (this.iz.raporIstendi) this.iz.raporIstendi();
    } else if (this.iz.rapor) {
      this.iz.rapor(M(j, 'r'));
    }
  }

  _konumGeldi(k) {
    const s = this.sonKonum;
    // Saklı eski konum yenisinin üstüne yazılmasın; aracın saati geri alınmışsa yine de kabul edilir
    if (k == null || s != null && k.zaman <= s.zaman && s.zaman - k.zaman < 3600000) return;
    this.sonKonum = k;
    if (this._karsiVar) this._karsiSon = simdi();
    this.iz.konum(k);
    this._konumSakla(k);
    if (this.birKez && !this.izliyor) for (const h of this.hatlar) if (h.acik) h.m.birak(this.kok + this.karsi + '/k');
    this.birKez = false;
  }

  _konumSakla(k) {
    const z = simdi();
    if (z - this.konumYazildi < 10000 && k.yolda) return;
    this.konumYazildi = z;
    this.depo.konumYaz(konumTel(k));
  }

  async _mesajGeldi(j, canli) {
    const m = mesajCoz(j, this.karsi);
    if (m == null || m.kim !== this.karsi || m.tur === OLAY) return;
    let e = this._ara(m.id);
    if (e == null) e = this.izler.get(m.id) || null;
    if (e != null) {
      // Aldığımızı duymamış: yeniden söylenir
      for (const h of this.hatlar) await this._onayYay(h, e);
      return;
    }
    m.ulasti = simdi();
    m.okundu = m.acildi = 0;
    if (m.dosya != null) m.dosya.burada = false;
    m.okuma = this.erkenOkuma.get(m.id) || null;
    this.erkenOkuma.delete(m.id);
    m.canli = canli;
    this._karsiSon = simdi();
    this._sonaEkle(m);
    await this._onayla(m);
    await this._yarimDosya(m);
    this.iz.geldi(m);
  }

  async _onayGeldi(konu, id, j) {
    const m = this._ara(id);
    if (m != null && m.kim === this.ben) {
      const u = S(j, 'u'), o = S(j, 'o'), a = S(j, 'a');
      let f = false;
      if (u > 0) this._konuSil(this.kok + this.ben + '/m/' + id);
      if (u > 0 && m.ulasti === 0) {
        m.ulasti = u;
        f = true;
      }
      if (S(j, 'b') === 1 && m.okundu === 0 && o === 0 && !m.okunuyor) {
        m.okunuyor = true;
        f = true;
      }
      if (o > 0 && m.okundu === 0) {
        m.okundu = o;
        m.okunuyor = false;
        m.sessiz = S(j, 's') === 1;
        f = true;
        if (m.okuma != null) {
          this._konuSil(this.kok + this.ben + '/s/' + id);
          this._dosyaSil(m.okuma);
          this.depo.dosyaSil(dosyaAdi(m.okuma));
          m.okuma = null;
        }
      }
      if (a > 0 && m.acildi === 0) {
        m.acildi = a;
        f = true;
      }
      if (S(j, 'f') === 1 && m.dosya != null && m.dosya.yuzde < 100) {
        m.dosya.yuzde = 100;
        this._dosyaSil(m.dosya);
        f = true;
      }
      if (m.gizli && !this._gidiyor(m)) {
        this._gizliyiSil(m);
      } else if (f) {
        this._kaydet(m);
        this._degisti();
      }
    }
    this._konuSil(konu);
  }

  // ------------------------------------------------------------------ dosya alma

  async _okumaGeldi(id, d) {
    if (d == null) return;
    const m = this._ara(id);
    if (m == null) {
      if (this.erkenOkuma.size > 20) this.erkenOkuma.clear();
      this.erkenOkuma.set(id, d);
      return;
    }
    if (m.kim !== this.karsi || m.okundu > 0 || m.okuma != null && (m.okuma.burada || m.okuma.id === d.id)) return;
    m.okuma = d;
    this._kaydet(m);
    await this._yarimDosya(m);
  }

  /** Mesajın eksik dosyaları varsa almaya başlar. */
  async _yarimDosya(m) {
    for (const d of [m.dosya, m.okundu > 0 ? null : m.okuma]) {
      if (d == null || d.burada || d.atildi || this.alimlar.has(d.id)) continue;
      /** Gelmekte olan dosya. Parçalar bütün hatlardan birden, her birinden ayrı ayrı istenir. */
      const a = {m, d, var: new Set(), istek: new Map(), sonParca: 0, parca: new Map()};
      // Sayfa kapanıp açıldıysa önceden inen parçalar depodadır
      try {
        const eski = await this.depo.parcalar(d.id);
        for (const [no, v] of eski) {
          if (no >= 0 && no < d.parca && v.length === Math.min(PARCA, d.boy - no * PARCA)) {
            a.var.add(no);
            a.parca.set(no, v);
          }
        }
      } catch (e) {
        // baştan iner
      }
      // Küçük dosya zaten yoldadır, biraz beklenir; büyüğü istenince gelir
      a.sonParca = d.boy <= HAZIR ? simdi() : 0;
      this.alimlar.set(d.id, a);
      const e = this.erken.get(d.id);
      this.erken.delete(d.id);
      if (e != null) for (const [no, v] of e) if (this.alimlar.has(d.id)) await this._parcaYaz(a, no, v);
      if (this.alimlar.has(d.id)) {
        if (a.var.size === d.parca) await this._dosyaBitti(a);
        else {
          await this._eksikIste(a);
          this._nobetKur(1000);
        }
      }
    }
  }

  async _parcaGeldi(h, ek, v) {
    const b = ek.indexOf('/');
    if (b < 1) return;
    const id = ek.substring(0, b), ns = ek.substring(b + 1);
    if (!/^\d{1,9}$/.test(ns)) return;
    const no = parseInt(ns, 10);
    const a = this.alimlar.get(id);
    if (a != null) {
      const i = a.istek.get(h);
      if (i != null && i.bekleyen.has(no)) i.geldi(simdi());
      await this._parcaYaz(a, no, v);
      return;
    }
    for (const m of this.liste) if (m.dosya != null && m.dosya.id === id || m.okuma != null && m.okuma.id === id) return;
    let e = this.erken.get(id);
    if (e == null) {
      if (this.erken.size > 8) this.erken.delete(this.erken.keys().next().value);
      this.erken.set(id, e = new Map());
    }
    if (e.size < 16) e.set(no, v);
  }

  async _parcaYaz(a, no, v) {
    const d = a.d;
    if (no < 0 || no >= d.parca || a.var.has(no) || v.length !== Math.min(PARCA, d.boy - no * PARCA)) return;
    a.parca.set(no, v);
    this.depo.parcaYaz(d.id, no, v);
    a.var.add(no);
    for (const i of a.istek.values()) i.bekleyen.delete(no);
    a.sonParca = simdi();
    const y = Math.floor(a.var.size * 100 / d.parca);
    if (Math.floor(y / 5) !== Math.floor(d.yuzde / 5) && a.m.dosya === d) {
      d.yuzde = y;
      this.iz.mesajlar();
    }
    d.yuzde = y;
    if (a.var.size === d.parca) await this._dosyaBitti(a);
    else if (d.boy > HAZIR) await this._eksikIste(a);
  }

  async _eksikIste(a) {
    const z = simdi();
    // Küçük dosya istenmeden yola çıkar: gelmeyen parçası istenir
    if (a.d.boy <= HAZIR && z - a.sonParca < this.ayar.parcaBekle) return;
    const yolda = new Set();
    for (const [h, i] of a.istek) {
      const olu = !h.acik || !h.karsiAcik;
      if (olu || i.bekleyen.size > 0 && z - i.son > i.sabir(this.ayar.parcaBekle)) {
        if (!olu) {
          // Bu hat takıldı: kalanı ötekiler taşır, o bir süre dinlenir
          i.pencere = PENCERE_AZ;
          i.ceza = z + this.ayar.parcaBekle * 2;
        }
        i.bekleyen.clear();
      }
      for (const n of i.bekleyen) yolda.add(n);
    }
    for (const h of this.hatlar) {
      if (!h.acik || !h.karsiAcik) continue;
      let i = a.istek.get(h);
      if (i == null) a.istek.set(h, i = new Istek());
      const b = i.bekleyen.size;
      // Boru boşalmadan yenisi istenir; istek başına en az birkaç parça olsun
      if (b * 2 > i.pencere || i.ceza > z && !this._hepsiCezali(a, z)) continue;
      const l = [];
      for (let n = 0; n < a.d.parca && b + l.length < i.pencere; n++) {
        if (a.var.has(n) || yolda.has(n)) continue;
        l.push(n);
        yolda.add(n);
        i.bekleyen.add(n);
      }
      if (l.length === 0) continue;
      if (b === 0) i.son = z;
      const k = this.kok + this.ben + '/i/' + a.d.id;
      this._yay(h, k, await this._kapat({p: l}, k), true, false, null);
    }
  }

  /** Dinlenmeyen hat kalmadıysa ceza beklenmez. */
  _hepsiCezali(a, z) {
    for (const h of this.hatlar) {
      const i = a.istek.get(h);
      if (h.acik && h.karsiAcik && (i == null || i.ceza <= z)) return false;
    }
    return true;
  }

  async _istekGeldi(h, id, j) {
    for (const m of this.liste) {
      const d = m.dosya != null && m.dosya.id === id ? m.dosya : m.okuma != null && m.okuma.id === id ? m.okuma : null;
      if (d == null || m.kim !== this.ben || !d.burada) continue;
      let g = this.giden.get(id);
      if (g == null) this.giden.set(id, g = new Set());
      const l = nesneMi(j) && Array.isArray(j.p) ? j.p : [];
      const veri = await this._gidenVeri(d);
      for (const o of l) {
        const i = typeof o === 'number' ? Math.trunc(o) : -1;
        if (i < 0 || i >= d.parca) continue;
        await this._parca(h, d, i, false, veri);
        g.add(i);
      }
      const y = Math.min(99, Math.floor(g.size * 100 / d.parca));
      if (d === m.dosya && y > d.yuzde) {
        d.yuzde = y;
        this.iz.mesajlar();
      }
      return;
    }
  }

  /** Parça parça istenen büyük dosya: her istekte depodan baştan okunmasın diye sonuncusu kısa süre bellekte tutulur. */
  async _gidenVeri(d) {
    const ad = dosyaAdi(d), s = this.gidenSon;
    clearTimeout(this.gidenSure);
    this.gidenSure = setTimeout(() => {
      this.gidenSon = null;
    }, 20000);
    // Denemelerde (Node) bu bekleme programı açık tutmasın
    if (this.gidenSure.unref) this.gidenSure.unref();
    if (s != null && s.ad === ad) return s.veri;
    const veri = await this.depo.dosyaOku(ad);
    this.gidenSon = veri == null ? null : {ad, veri};
    return veri;
  }

  async _dosyaBitti(a) {
    const d = a.d;
    this.alimlar.delete(d.id);
    const v = new Uint8Array(d.boy);
    for (const [no, p] of a.parca) v.set(p, no * PARCA);
    a.parca.clear();
    if (d.ozet !== b64(await ozetle(v))) {
      this.gunluk('dosya bozuk geldi, yeniden istenecek');
      this.depo.parcaSil(d.id);
      d.yuzde = 0;
      await this._yarimDosya(a.m);
      return;
    }
    try {
      await this.depo.dosyaYaz(dosyaAdi(d), v);
    } catch (e) {
      this.gunluk('dosya saklanamadı: ' + e);
      return;
    }
    this.depo.parcaSil(d.id);
    d.burada = true;
    d.yuzde = 100;
    if (d === a.m.dosya) await this._onayla(a.m);
    else this._kaydet(a.m);
    this.iz.dosya(a.m, d);
    this._degisti();
  }
}

/** Fotoğraf, video ve sesler bu cihazda en çok bu kadar yer tutar; aşınca en eskisinden silinir. */
Kopru.yer = 200 * (1 << 20);

/** Dosyası burada ya da artık gerekmiyor: karşı taraf yollamayı bırakabilir. */
function tamam(m) {
  return m.silindi > 0 || m.dosya != null && m.dosya.burada;
}

// ---------------------------------------------------------------------------------------------- BellekDepo

/** Yalnız bellekte duran depo: denemeler ve kalıcı deponun açılamadığı tarayıcılar için. */
export class BellekDepo {
  constructor() {
    this.kayitlar = new Map();
    this.konum = null;
    this.dosya = new Map();
    this.parca = new Map();
  }

  async oku() {
    return {kayitlar: [...this.kayitlar.values()], konum: this.konum};
  }

  /** Var olan satır yerinde güncellenir, yenisi sona eklenir. */
  yaz(j) {
    this.kayitlar.set(j.i, j);
  }

  sil(id) {
    this.kayitlar.delete(id);
  }

  topla(l) {
    this.kayitlar = new Map(l.map(j => [j.i, j]));
  }

  konumYaz(j) {
    this.konum = j;
  }

  async dosyaYaz(ad, v) {
    this.dosya.set(ad, {v, zaman: Date.now()});
  }

  async dosyaOku(ad) {
    const x = this.dosya.get(ad);
    return x ? x.v : null;
  }

  dosyaSil(ad) {
    this.dosya.delete(ad);
  }

  async dosyalar() {
    return [...this.dosya].map(([ad, x]) => ({ad, zaman: x.zaman}));
  }

  parcaYaz(id, no, v) {
    if (!this.parca.has(id)) this.parca.set(id, new Map());
    this.parca.get(id).set(no, v);
  }

  async parcalar(id) {
    return this.parca.get(id) || new Map();
  }

  parcaSil(id) {
    this.parca.delete(id);
  }
}
