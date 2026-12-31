// Bizim Yol'un tarayıcıdaki kalıcı deposu (IndexedDB): yazışma defteri, anahtar ve ayarlar, dosyalar, inmekte olan parçalar.
// Köprü (kopru.js) bu arayüzü bekler. Yazmalar sırayla işlenir; hata olursa uygulama çalışmayı sürdürür.

const AD = 'bizimyol', SURUM = 1;

function iste(r) {
  return new Promise((tamam, olmadi) => {
    r.onsuccess = () => tamam(r.result);
    r.onerror = () => olmadi(r.error);
  });
}

export class Depo {
  constructor(vt) {
    this.vt = vt;
    this.sira = 0;
    this.siralar = new Map();
    /** Küçük ayarlar bellekte de durur: ekran beklemeden okur. */
    this.ayarlar = new Map();
  }

  static async ac() {
    const r = indexedDB.open(AD, SURUM);
    r.onupgradeneeded = () => {
      const vt = r.result;
      if (!vt.objectStoreNames.contains('defter')) vt.createObjectStore('defter', {keyPath: 'i'});
      if (!vt.objectStoreNames.contains('ayar')) vt.createObjectStore('ayar');
      if (!vt.objectStoreNames.contains('dosya')) vt.createObjectStore('dosya', {keyPath: 'ad'});
      if (!vt.objectStoreNames.contains('parca')) vt.createObjectStore('parca', {keyPath: ['id', 'no']});
    };
    const d = new Depo(await iste(r));
    const t = d.vt.transaction('ayar');
    const [adlar, degerler] = await Promise.all([iste(t.objectStore('ayar').getAllKeys()), iste(t.objectStore('ayar').getAll())]);
    adlar.forEach((a, i) => d.ayarlar.set(a, degerler[i]));
    return d;
  }

  _yaz(depo, is) {
    try {
      const t = this.vt.transaction(depo, 'readwrite');
      is(t.objectStore(depo));
      return new Promise(tamam => {
        t.oncomplete = () => tamam(true);
        t.onerror = t.onabort = () => tamam(false);
      });
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  // ------------------------------------------------------------------ ayarlar

  ayar(ad, yoksa) {
    return this.ayarlar.has(ad) ? this.ayarlar.get(ad) : yoksa;
  }

  ayarYaz(ad, deger) {
    this.ayarlar.set(ad, deger);
    return this._yaz('ayar', s => s.put(deger, ad));
  }

  ayarSil(ad) {
    this.ayarlar.delete(ad);
    return this._yaz('ayar', s => s.delete(ad));
  }

  // ------------------------------------------------------------------ köprünün defteri

  async oku() {
    const l = await iste(this.vt.transaction('defter').objectStore('defter').getAll());
    l.sort((a, b) => a.sira - b.sira);
    this.siralar.clear();
    this.sira = 0;
    for (const x of l) {
      this.siralar.set(x.i, x.sira);
      this.sira = Math.max(this.sira, x.sira + 1);
    }
    return {kayitlar: l.map(x => x.j), konum: this.ayar('konum', null)};
  }

  /** Var olan satır yerinde güncellenir, yenisi sona eklenir. */
  yaz(j) {
    let n = this.siralar.get(j.i);
    if (n === undefined) this.siralar.set(j.i, n = this.sira++);
    this._yaz('defter', s => s.put({i: j.i, sira: n, j}));
  }

  sil(id) {
    this.siralar.delete(id);
    this._yaz('defter', s => s.delete(id));
  }

  /** Defteri baştan yazar: silinenlerin yazısı depoda da kalmaz. */
  topla(l) {
    this.siralar.clear();
    this.sira = 0;
    this._yaz('defter', s => {
      s.clear();
      for (const j of l) {
        const n = this.sira++;
        this.siralar.set(j.i, n);
        s.put({i: j.i, sira: n, j});
      }
    });
  }

  konumYaz(j) {
    this.ayarYaz('konum', j);
  }

  // ------------------------------------------------------------------ dosyalar

  async dosyaYaz(ad, v) {
    const tampon = v.buffer.byteLength === v.length ? v.buffer : v.slice().buffer;
    if (!await this._yaz('dosya', s => s.put({ad, v: tampon, zaman: Date.now()}))) throw new Error('depo dolu olabilir');
  }

  async dosyaOku(ad) {
    try {
      const x = await iste(this.vt.transaction('dosya').objectStore('dosya').get(ad));
      return x ? new Uint8Array(x.v) : null;
    } catch (e) {
      return null;
    }
  }

  dosyaSil(ad) {
    this._yaz('dosya', s => s.delete(ad));
  }

  async dosyalar() {
    const l = [];
    await new Promise((tamam, olmadi) => {
      const r = this.vt.transaction('dosya').objectStore('dosya').openCursor();
      r.onerror = () => olmadi(r.error);
      r.onsuccess = () => {
        const c = r.result;
        if (!c) return tamam();
        l.push({ad: c.value.ad, zaman: c.value.zaman});
        c.continue();
      };
    });
    return l;
  }

  parcaYaz(id, no, v) {
    this._yaz('parca', s => s.put({id, no, v: v.slice().buffer}));
  }

  async parcalar(id) {
    const m = new Map();
    const l = await iste(this.vt.transaction('parca').objectStore('parca').getAll(IDBKeyRange.bound([id, 0], [id, 1e9])));
    for (const x of l) m.set(x.no, new Uint8Array(x.v));
    return m;
  }

  parcaSil(id) {
    this._yaz('parca', s => s.delete(IDBKeyRange.bound([id, 0], [id, 1e9])));
  }

  /** Arabayı ayırırken: yazışma, dosyalar ve anahtar bu cihazdan silinir. */
  async herSeyiSil() {
    this.siralar.clear();
    this.sira = 0;
    this.ayarlar.clear();
    for (const d of ['defter', 'dosya', 'parca', 'ayar']) await this._yaz(d, s => s.clear());
  }
}
