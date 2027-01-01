// Tarayıcıdan arabaya bağlantı: USB üstünden ADB. Başka hiçbir dosyaya ya da kitaplığa bağlı değildir.
// Araba ilk bağlantıda kendi ekranında sorar; kullanıcı onaylamadan hiçbir komut çalışmaz.

const CNXN = 0x4e584e43, AUTH = 0x48545541, OPEN = 0x4e45504f, OKAY = 0x59414b4f, CLSE = 0x45534c43, WRTE = 0x45545257, STLS = 0x534c5453;
const SURUM = 0x01000000;
const EN_COK = 256 * 1024;
const ES_PARCA = 64 * 1024; // eşitleme (dosya gönderme) kuralının tek parçada izin verdiği en çok veri
// İmzalanacak 20 baytın önüne gelen SHA-1 başlığı (PKCS#1 v1.5)
const SHA1_BASLIK = Uint8Array.of(0x30, 0x21, 0x30, 0x09, 0x06, 0x05, 0x2b, 0x0e, 0x03, 0x02, 0x1a, 0x05, 0x00, 0x04, 0x14);
const BOS = new Uint8Array(0);
const yaziya = new TextDecoder();
const bayta = new TextEncoder();

/** neden: desteksiz | yok | mesgul | koptu | onaylanmadi | eski-usul-degil | zaman | reddedildi | gonderilemedi */
export class AdbHata extends Error {
  constructor(neden, ileti) {
    super(ileti);
    this.name = 'AdbHata';
    this.neden = neden;
  }
}

// ------------------------------------------------------------------ sayılar

function b64urlBayt(s) {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  const ikili = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
  const b = new Uint8Array(ikili.length);
  for (let i = 0; i < b.length; i++) b[i] = ikili.charCodeAt(i);
  return b;
}

function baytSayi(b) {
  let x = 0n;
  for (const k of b) x = (x << 8n) | BigInt(k);
  return x;
}

/** Sayıyı verilen boyda, büyük uçtan başlayarak yazar. */
function sayiBayt(x, boy) {
  const b = new Uint8Array(boy);
  for (let i = boy - 1; i >= 0; i--) {
    b[i] = Number(x & 0xffn);
    x >>= 8n;
  }
  return b;
}

function usMod(taban, us, mod) {
  let sonuc = 1n;
  let t = taban % mod;
  while (us > 0n) {
    if (us & 1n) sonuc = (sonuc * t) % mod;
    t = (t * t) % mod;
    us >>= 1n;
  }
  return sonuc;
}

/** a'nın 2^32'ye göre tersi (a tek sayı olmalı). */
function ters32(a) {
  const M = 1n << 32n;
  let x = 1n;
  for (let i = 0; i < 6; i++) x = (x * (2n - ((a * x) % M) + M)) % M;
  return x;
}

function base64(b) {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}

function birlestir(parcalar) {
  let n = 0;
  for (const p of parcalar) n += p.length;
  const b = new Uint8Array(n);
  let o = 0;
  for (const p of parcalar) {
    b.set(p, o);
    o += p.length;
  }
  return b;
}

function u32(x) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, x >>> 0, true);
  return b;
}

// ------------------------------------------------------------------ anahtar

/** Bu tarayıcının arabaya kendini tanıttığı anahtar. Saklanan biçim: { n, e, d } (JWK'deki gibi base64url). */
export const Anahtar = {
  async uret() {
    const cift = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-1' },
      true,
      ['sign', 'verify'],
    );
    const j = await crypto.subtle.exportKey('jwk', cift.privateKey);
    return { n: j.n, e: j.e, d: j.d };
  },

  gecerli(a) {
    try {
      return !!a && baytSayi(b64urlBayt(a.n)).toString(2).length === 2048 && baytSayi(b64urlBayt(a.e)) > 1n && baytSayi(b64urlBayt(a.d)) > 1n;
    } catch {
      return false;
    }
  },

  /** Arabanın gönderdiği 20 baytlık jetonu imzalar (jeton zaten özet sayılır, yeniden özetlenmez). */
  imzala(a, jeton) {
    const n = baytSayi(b64urlBayt(a.n));
    const d = baytSayi(b64urlBayt(a.d));
    const dolgu = new Uint8Array(256).fill(0xff);
    const son = birlestir([SHA1_BASLIK, jeton]);
    dolgu[0] = 0;
    dolgu[1] = 1;
    dolgu[256 - son.length - 1] = 0;
    dolgu.set(son, 256 - son.length);
    return sayiBayt(usMod(baytSayi(dolgu), d, n), 256);
  },

  /** ADB'nin beklediği açık anahtar düzeni: boy, n0inv, n, rr, e; hepsi küçük uçtan başlayarak. */
  acik(a) {
    const n = baytSayi(b64urlBayt(a.n));
    const e = baytSayi(b64urlBayt(a.e));
    const M = 1n << 32n;
    const b = new Uint8Array(4 + 4 + 256 + 256 + 4);
    const g = new DataView(b.buffer);
    g.setUint32(0, 64, true);
    g.setUint32(4, Number((M - ters32(n % M)) % M), true);
    b.set(sayiBayt(n, 256).reverse(), 8);
    b.set(sayiBayt((1n << 4096n) % n, 256).reverse(), 264);
    g.setUint32(520, Number(e), true);
    return b;
  },

  acikYazi(a, ad) {
    return bayta.encode(base64(Anahtar.acik(a)) + ' ' + ad + '\0');
  },
};

// ------------------------------------------------------------------ USB taşıması

const SINIF = 0xff, ALT_SINIF = 0x42, KURAL = 0x01;

function adbArayuzu(cihaz) {
  for (const yapi of cihaz.configurations || []) {
    for (const arayuz of yapi.interfaces) {
      for (const secenek of arayuz.alternates) {
        if (secenek.interfaceClass === SINIF && secenek.interfaceSubclass === ALT_SINIF && secenek.interfaceProtocol === KURAL) {
          const giris = secenek.endpoints.find((u) => u.direction === 'in' && u.type === 'bulk');
          const cikis = secenek.endpoints.find((u) => u.direction === 'out' && u.type === 'bulk');
          if (giris && cikis) return { yapi, arayuz, secenek, giris, cikis };
        }
      }
    }
  }
  return null;
}

export class UsbTasima {
  static SUZGEC = [{ classCode: SINIF, subclassCode: ALT_SINIF, protocolCode: KURAL }];

  static destek() {
    return typeof navigator !== 'undefined' && !!navigator.usb && typeof navigator.usb.requestDevice === 'function';
  }

  /** Daha önce izin verilmiş ve şu an takılı olan arabalar. */
  static async bilinenler() {
    const hepsi = await navigator.usb.getDevices();
    return hepsi.filter((c) => adbArayuzu(c));
  }

  /** Tarayıcının kendi cihaz seçme penceresini açar. Kullanıcı seçmezse ya da liste boşsa "yok" hatası verir. */
  static async sor() {
    try {
      return await navigator.usb.requestDevice({ filters: UsbTasima.SUZGEC });
    } catch (e) {
      if (e && e.name === 'NotFoundError') throw new AdbHata('yok', 'cihaz seçilmedi');
      if (e && e.name === 'SecurityError') throw new AdbHata('desteksiz', 'bu sayfada USB kullanılamıyor');
      throw e;
    }
  }

  constructor(cihaz) {
    this.cihaz = cihaz;
    this.acik = false;
  }

  get ad() {
    const c = this.cihaz;
    return [c.manufacturerName, c.productName].filter(Boolean).join(' ').trim();
  }

  async ac() {
    const c = this.cihaz;
    try {
      await c.open();
    } catch (e) {
      throw new AdbHata('mesgul', 'cihaz açılamadı: ' + (e && e.message));
    }
    const y = adbArayuzu(c);
    if (!y) {
      await this.kapat();
      throw new AdbHata('yok', 'bu cihazda ADB arayüzü yok');
    }
    try {
      if (!c.configuration || c.configuration.configurationValue !== y.yapi.configurationValue) await c.selectConfiguration(y.yapi.configurationValue);
      await c.claimInterface(y.arayuz.interfaceNumber);
      if (y.arayuz.alternates.length > 1 || y.secenek.alternateSetting !== 0) await c.selectAlternateInterface(y.arayuz.interfaceNumber, y.secenek.alternateSetting);
    } catch (e) {
      await this.kapat();
      throw new AdbHata('mesgul', 'arayüz alınamadı: ' + (e && e.message));
    }
    this.arayuzNo = y.arayuz.interfaceNumber;
    this.giris = y.giris.endpointNumber;
    this.cikis = y.cikis.endpointNumber;
    this.girisBoy = y.giris.packetSize || 512;
    this.cikisBoy = y.cikis.packetSize || 512;
    this.acik = true;
  }

  async #gonder(b) {
    const s = await this.cihaz.transferOut(this.cikis, b);
    if (s.status !== 'ok') throw new AdbHata('koptu', 'yazılamadı: ' + s.status);
    // Boy, paket boyunun tam katıysa aktarımın bittiğini boş bir paket bildirir
    if (b.length > 0 && b.length % this.cikisBoy === 0) await this.cihaz.transferOut(this.cikis, BOS);
  }

  async yaz(baslik, veri) {
    try {
      await this.#gonder(baslik);
      if (veri.length) await this.#gonder(veri);
    } catch (e) {
      if (e instanceof AdbHata) throw e;
      throw new AdbHata('koptu', 'yazılamadı: ' + (e && e.message));
    }
  }

  async #al(boy) {
    for (;;) {
      const s = await this.cihaz.transferIn(this.giris, boy);
      if (s.status === 'stall') {
        await this.cihaz.clearHalt('in', this.giris);
        continue;
      }
      if (s.status !== 'ok') throw new AdbHata('koptu', 'okunamadı: ' + s.status);
      return new Uint8Array(s.data.buffer, s.data.byteOffset, s.data.byteLength);
    }
  }

  /** Bir ileti okur: 24 baytlık başlık ile (varsa) verisi. */
  async oku() {
    try {
      let baslik;
      do {
        baslik = await this.#al(Math.max(24, this.girisBoy));
      } while (baslik.length !== 24); // boş ya da yarım kalmış aktarım: atla
      const g = new DataView(baslik.buffer, baslik.byteOffset, 24);
      const n = g.getUint32(12, true);
      if (n > 4 * 1024 * 1024) throw new AdbHata('koptu', 'beklenmeyen ileti boyu');
      const parcalar = [];
      let alinan = 0;
      while (alinan < n) {
        const p = await this.#al(n - alinan);
        if (!p.length) continue;
        parcalar.push(p);
        alinan += p.length;
      }
      return { baslik: baslik.slice(), veri: parcalar.length === 1 ? parcalar[0].slice() : birlestir(parcalar) };
    } catch (e) {
      if (e instanceof AdbHata) throw e;
      throw new AdbHata('koptu', 'okunamadı: ' + (e && e.message));
    }
  }

  async kapat() {
    this.acik = false;
    try {
      if (this.arayuzNo !== undefined) await this.cihaz.releaseInterface(this.arayuzNo);
    } catch {
      /* zaten bırakılmış */
    }
    try {
      await this.cihaz.close();
    } catch {
      /* zaten kapalı */
    }
  }
}

// ------------------------------------------------------------------ ADB

/**
 * tasima: { yaz(baslik, veri), oku() -> { baslik, veri }, kapat() } sağlayan herhangi bir nesne (USB ya da deneme).
 */
export class Adb {
  constructor(tasima) {
    this.t = tasima;
    this.sira = 0;
    this.enCok = 4096;
    this.kim = '';
    this.bagli = false;
    this.kuyruk = Promise.resolve();
  }

  async #yaz(komut, a0, a1, veri = BOS) {
    let toplam = 0;
    for (let i = 0; i < veri.length; i++) toplam = (toplam + veri[i]) >>> 0;
    const b = new Uint8Array(24);
    const g = new DataView(b.buffer);
    g.setUint32(0, komut, true);
    g.setUint32(4, a0 >>> 0, true);
    g.setUint32(8, a1 >>> 0, true);
    g.setUint32(12, veri.length, true);
    g.setUint32(16, toplam, true);
    g.setUint32(20, (komut ^ 0xffffffff) >>> 0, true);
    await this.t.yaz(b, veri);
  }

  async #oku(zamanMs) {
    const okuma = this.t.oku();
    let p;
    if (zamanMs) {
      let sayac;
      const sure = new Promise((_, ret) => {
        sayac = setTimeout(() => ret(new AdbHata('zaman', 'araba yanıt vermedi')), zamanMs);
      });
      try {
        p = await Promise.race([okuma, sure]);
      } catch (e) {
        if (e instanceof AdbHata && e.neden === 'zaman') {
          // Bekleyen okuma iptal edilemez; bağlantı bırakılır ki yarım ileti sonraki işi bozmasın
          okuma.catch(() => {});
          this.bagli = false;
          await this.t.kapat();
        }
        throw e;
      } finally {
        clearTimeout(sayac);
      }
    } else {
      p = await okuma;
    }
    const g = new DataView(p.baslik.buffer, p.baslik.byteOffset, 24);
    const komut = g.getUint32(0, true);
    if (g.getUint32(20, true) !== ((komut ^ 0xffffffff) >>> 0) || g.getUint32(12, true) !== p.veri.length) throw new AdbHata('koptu', 'bozuk ileti');
    return { komut, a0: g.getUint32(4, true), a1: g.getUint32(8, true), veri: p.veri };
  }

  /** İşleri sıraya dizer: aynı anda tek konuşma. */
  #sirayla(is) {
    const sonuc = this.kuyruk.then(is, is);
    this.kuyruk = sonuc.catch(() => {});
    return sonuc;
  }

  /**
   * Arabayla tanışır. anahtar: { n, e, d }. soruldu: araba ekranda onay sorusunu gösterdiğinde çağrılır.
   * Dönen: arabanın kendini tanıttığı yazı.
   */
  async tanis(anahtar, { soruldu, ad = 'asistan@site' } = {}) {
    await this.#yaz(CNXN, SURUM, EN_COK, bayta.encode('host::\0'));
    let imzalandi = false, gonderildi = false;
    for (;;) {
      const p = await this.#oku(gonderildi ? 0 : 15000);
      if (p.komut === CNXN) {
        this.enCok = Math.max(4096, Math.min(EN_COK, p.a1 || 4096));
        this.kim = yaziya.decode(p.veri).replace(/\0/g, '');
        this.bagli = true;
        return this.kim;
      }
      if (p.komut === STLS) throw new AdbHata('eski-usul-degil', 'araba eşleştirmeli bağlantı istiyor');
      if (p.komut !== AUTH || p.a0 !== 1) continue;
      if (!imzalandi) {
        // Daha önce onaylanmış anahtar: araba sormadan kabul eder
        imzalandi = true;
        await this.#yaz(AUTH, 2, 0, Anahtar.imzala(anahtar, p.veri));
      } else if (!gonderildi) {
        gonderildi = true;
        await this.#yaz(AUTH, 3, 0, Anahtar.acikYazi(anahtar, ad));
        if (soruldu) soruldu();
      } else {
        throw new AdbHata('onaylanmadi', 'anahtar kabul edilmedi');
      }
    }
  }

  /** Arabada bir komut çalıştırır, yazdığı her şeyi döndürür. */
  calistir(kabuk, { zamanMs = 60000 } = {}) {
    return this.#sirayla(async () => {
      const ben = ++this.sira;
      let o = 0;
      const parcalar = [];
      let boy = 0;
      await this.#yaz(OPEN, ben, 0, bayta.encode('shell:' + kabuk + '\0'));
      for (;;) {
        const p = await this.#oku(zamanMs);
        if (p.a1 !== ben) continue;
        if (p.komut === OKAY) {
          o = p.a0;
        } else if (p.komut === WRTE) {
          parcalar.push(p.veri);
          boy += p.veri.length;
          if (boy > 4000000) throw new AdbHata('koptu', 'çok uzun yanıt');
          await this.#yaz(OKAY, ben, p.a0);
        } else if (p.komut === CLSE) {
          await this.#yaz(CLSE, ben, p.a0 || o);
          return yaziya.decode(birlestir(parcalar)).replace(/\r\n/g, '\n').trim();
        }
      }
    });
  }

  /**
   * Arabaya bir dosya yazar. veri: Uint8Array. ilerleme(gonderilen, toplam) her parçadan sonra çağrılır.
   */
  gonder(yol, veri, { mod = 0o644, ilerleme, zamanMs = 60000 } = {}) {
    // Bilgisayardaki adb gibi: izin bitlerinin yanında "olağan dosya" türü de bildirilir
    const tur = (mod & 0o777) | 0o100000;
    return this.#sirayla(async () => {
      const ben = ++this.sira;
      let o = 0;
      const gelen = [];
      let kapandi = false;

      // Karşıdan bir ileti alır; gelen veriyi biriktirir. Dönen: OKAY geldiyse true.
      const dinle = async () => {
        const p = await this.#oku(zamanMs);
        if (p.a1 !== ben) return false;
        if (p.komut === OKAY) {
          o = p.a0;
          return true;
        }
        if (p.komut === WRTE) {
          gelen.push(p.veri);
          await this.#yaz(OKAY, ben, p.a0);
        } else if (p.komut === CLSE) {
          kapandi = true;
        }
        return false;
      };
      const hata = () => {
        const b = birlestir(gelen);
        if (b.length >= 8 && yaziya.decode(b.subarray(0, 4)) === 'FAIL') return yaziya.decode(b.subarray(8, 8 + new DataView(b.buffer, b.byteOffset + 4, 4).getUint32(0, true)));
        return null;
      };
      // Bir parçayı yazar ve arabanın "aldım" demesini bekler
      const akit = async (parca) => {
        await this.#yaz(WRTE, ben, o, parca);
        for (;;) {
          if (await dinle()) return;
          if (kapandi) throw new AdbHata('gonderilemedi', hata() || 'araba dosyayı almayı bıraktı');
        }
      };

      await this.#yaz(OPEN, ben, 0, bayta.encode('sync:\0'));
      while (!(await dinle())) {
        if (kapandi) throw new AdbHata('reddedildi', 'araba dosya almayı kabul etmedi');
      }

      const hedef = bayta.encode(yol + ',' + tur);
      let bekleyen = [bayta.encode('SEND'), u32(hedef.length), hedef];
      let bekleyenBoy = 8 + hedef.length;
      const bosalt = async () => {
        if (!bekleyenBoy) return;
        const b = birlestir(bekleyen);
        bekleyen = [];
        bekleyenBoy = 0;
        for (let i = 0; i < b.length; i += this.enCok) await akit(b.subarray(i, Math.min(b.length, i + this.enCok)));
      };
      for (let i = 0; i < veri.length; i += ES_PARCA) {
        const parca = veri.subarray(i, Math.min(veri.length, i + ES_PARCA));
        if (bekleyenBoy + 8 + parca.length > this.enCok) await bosalt();
        bekleyen.push(bayta.encode('DATA'), u32(parca.length), parca);
        bekleyenBoy += 8 + parca.length;
        if (bekleyenBoy >= this.enCok) await bosalt();
        if (ilerleme) ilerleme(Math.min(veri.length, i + parca.length), veri.length);
      }
      bekleyen.push(bayta.encode('DONE'), u32(Math.floor(Date.now() / 1000)));
      bekleyenBoy += 8;
      await bosalt();

      // Arabanın yanıtı: "OKAY" ya da "FAIL" + neden
      for (;;) {
        const b = birlestir(gelen);
        if (b.length >= 8) {
          const ne = yaziya.decode(b.subarray(0, 4));
          if (ne === 'FAIL') {
            if (b.length >= 8 + new DataView(b.buffer, b.byteOffset + 4, 4).getUint32(0, true)) throw new AdbHata('gonderilemedi', hata());
          } else if (ne === 'OKAY') {
            break;
          } else {
            throw new AdbHata('gonderilemedi', 'beklenmeyen yanıt');
          }
        }
        if (kapandi) throw new AdbHata('gonderilemedi', hata() || 'araba yanıt vermeden kapattı');
        await dinle();
      }
      // Bitti: akışı kapat. Araba "aldım" demeden kendi tarafını kapatabilir; ikisi de olağan.
      await this.#yaz(WRTE, ben, o, birlestir([bayta.encode('QUIT'), u32(0)]));
      while (!kapandi && !(await dinle())) {
        /* OKAY ya da CLSE gelene kadar */
      }
      await this.#yaz(CLSE, ben, o);
    });
  }

  async kapat() {
    this.bagli = false;
    await this.t.kapat();
  }
}
