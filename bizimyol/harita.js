// Bizim Yol'un canlı haritası: Android'deki Harita.java'nın tarayıcıdaki karşılığı. MapLibre GL JS ile çizilir, harita verisi OpenFreeMap'ten gelir.
// Araba iki haber arasında yumuşakça yürütülür, harita onu izler. Büyük haritada elle kaydırılınca izleme durur, "ortala" ile geri gelir.
// Kütüphane yüklenemezse (internet yok, engelli) uygulama haritasız çalışmayı sürdürür.

const SURUM = '4.7.1';
const KOK = 'https://cdn.jsdelivr.net/npm/maplibre-gl@' + SURUM + '/dist/';
// Dosyaların özeti (sha256): değişmiş bir dosyayı tarayıcı çalıştırmaz
const BETIK = {ad: 'maplibre-gl.js', ozet: 'sha256-vpYzxNhw4m+zfxz+XFp3GBZnEUAD6hYgeseFDY2ordE='};
const BICIM = {ad: 'maplibre-gl.css', ozet: 'sha256-V2sIX92Uh6ZaGSFTKMHghsB85b9toJtmazgG09AI2uk='};
/** Arabanın yeri gelene dek görünen yer: Türkiye'nin ortası [boylam, enlem]. */
const TURKIYE = [35.4, 39.1];

let yukleme = null;

/**
 * Harita kütüphanesini bir kez yükler; olmazsa nedenini söyleyen hata fırlatır.
 * baska: yalnız bu bilgisayardaki denemelerde, kütüphanenin yerine geçen dosyanın adresi.
 */
export function kutuphane(baska) {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (yukleme) return yukleme;
  yukleme = new Promise((tamam, olmadi) => {
    const eklenen = [];
    let bicimGeldi = !!baska, betikGeldi = false;
    if (!baska) {
      const b = document.createElement('link');
      b.rel = 'stylesheet';
      b.href = KOK + BICIM.ad;
      b.integrity = BICIM.ozet;
      b.crossOrigin = 'anonymous';
      b.referrerPolicy = 'no-referrer';
      b.onload = () => {
        bicimGeldi = true;
        if (betikGeldi) bitir(null);
      };
      b.onerror = () => bitir('harita biçimi yüklenemedi');
      document.head.append(b);
      eklenen.push(b);
    }
    const s = document.createElement('script');
    s.src = baska || KOK + BETIK.ad;
    if (!baska) {
      s.integrity = BETIK.ozet;
      s.crossOrigin = 'anonymous';
      s.referrerPolicy = 'no-referrer';
    }
    s.async = true;
    eklenen.push(s);
    const bitir = hata => {
      clearTimeout(sure);
      s.onload = s.onerror = null;
      if (!hata && window.maplibregl) return tamam(window.maplibregl);
      // Yarım kalan parçalar sayfada durmasın: bir sonraki deneme baştan yükler
      for (const e of eklenen) e.remove();
      olmadi(new Error(hata || 'kütüphane açılmadı'));
    };
    const sure = setTimeout(() => bitir('kütüphane zamanında gelmedi'), 25000);
    s.onload = () => {
      betikGeldi = true;
      if (bicimGeldi) bitir(null);
    };
    s.onerror = () => bitir('kütüphane yüklenemedi');
    document.head.append(s);
  });
  yukleme.catch(() => {
    yukleme = null;
  });
  return yukleme;
}

/** İki nokta arası metre; kısa mesafe için yeterli. */
function uzaklik(e1, b1, e2, b2) {
  const r = Math.PI / 180, x = (b2 - b1) * r * Math.cos((e1 + e2) / 2 * r), y = (e2 - e1) * r;
  return Math.sqrt(x * x + y * y) * 6371000;
}

/** İki yön arasındaki en kısa dönüş (derece, -180..180). */
function fark(y, hedef) {
  return ((hedef - y) % 360 + 540) % 360 - 180;
}

function ad(f) {
  const p = f.properties || {};
  for (const k of ['name:latin', 'name']) if (typeof p[k] === 'string' && p[k] !== '') return p[k];
  return '';
}

/** Arabanın işareti (Harita.Isaret): yoldayken yönünü gösteren ok ve nabız, park halindeyken "P" iğnesi. */
function isaretOgesi() {
  const e = document.createElement('div');
  e.className = 'araba-isaret park';
  e.innerHTML = '<svg viewBox="-88 -88 176 176" width="176" height="176" aria-hidden="true">'
    + '<g class="canli-ciz"><circle class="nabiz" r="26"/><circle class="golgeli" r="25" fill="#fff"/><circle class="govde" r="21"/>'
    + '<g class="ok"><path d="M0 -13.5L10 11.5L0 5.8L-10 11.5Z" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></g></g>'
    + '<g class="park-ciz"><path class="golgeli" d="M0 0C0 0 28 -28 28 -48A28 28 0 1 0 -28 -48C-28 -28 0 0 0 0Z" fill="#fff"/>'
    + '<path class="govde" d="M0 -6.5C0 -6.5 23.5 -30.5 23.5 -48A23.5 23.5 0 1 0 -23.5 -48C-23.5 -30.5 0 -6.5 0 -6.5Z"/>'
    + '<path d="M-6.5 -36V-59.5H2.3A7.4 7.4 0 0 1 2.3 -44.7H-6.5" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';
  return e;
}

export class Harita {
  /** iz: {yer(cadde, semt), takip(b), hata(s)} */
  constructor(ml, kutu, stil, iz) {
    this.ml = ml;
    this.kutu = kutu;
    this.iz = iz;
    this.son = null;
    this.canli = false;
    this.konumAcik = true;
    this.takip = true;
    this.buyukmu = false;
    this.acik = !document.hidden;
    this.bitti = false;
    // Çizilen yer (e, b), yürüyüşün başı (e0, b0) ve hedefi (e1, b1)
    this.e = this.b = this.e0 = this.b0 = this.e1 = this.b1 = 0;
    this.yon = this.yonHedef = 0;
    this.sure = this.t0 = this.sonGelen = 0;
    this.zum = 15.7;
    this.ustPay = 40;
    this.altPay = 0;
    this.kare = 0;
    this.bekleyen = null;
    this.sonKare = this.sonIz = this.sonSorgu = 0;
    this.sorE = this.sorB = this.semtE = this.semtB = 0;
    this.sonCadde = this.sonSemt = '';
    this.donus = false;
    this.isaretKonum = '';
    this.isaretYon = null;
    // Haritanın içindeki araba resmi yerine kendi işaretimiz kullanılır
    stil.layers = stil.layers.filter(k => k.id !== 'araba');
    delete stil.sources.araba;
    this.map = new ml.Map({container: kutu, style: stil, center: TURKIYE, zoom: this._turkiye(), minZoom: 2, maxZoom: 18.5, attributionControl: false, dragRotate: false, pitchWithRotate: false,
      touchPitch: false, maxPitch: 0, renderWorldCopies: true});
    this.map.addControl(new ml.AttributionControl({compact: true}), 'bottom-left');
    // Harita verisinin kaynağı önce açık yazılır; birkaç saniye sonra küçük haritayı örtmesin diye "i" düğmesine toplanır (dokununca yine açılır)
    this.map.once('idle', () => {
      this.kaynakSaat = setTimeout(() => {
        const k = kutu.querySelector('.maplibregl-ctrl-attrib.maplibregl-compact-show');
        if (k == null) return;
        k.classList.remove('maplibregl-compact-show');
        k.removeAttribute('open');
      }, 6000);
    });
    this._hareket(false);
    this.ogesi = isaretOgesi();
    this.isaret = new ml.Marker({element: this.ogesi, anchor: 'center'});
    this.isaretEkli = false;
    this.map.on('load', () => {
      this._izCiz();
      this._kamera();
      this._baslat();
    });
    this.map.once('styledata', () => this._izCiz());
    let hataSay = 0;
    this.map.on('error', o => {
      if (hataSay++ < 3 && iz.hata) iz.hata(String(o && o.error && o.error.message || 'harita hatası').substring(0, 160));
    });
    this.map.on('moveend', () => {
      if (!this.takip && !this.donus) this.zum = this.map.getZoom();
    });
    // Nida haritayı eline aldı: izleme durur, harita onun bıraktığı yerde kalır
    const birak = o => {
      if (o && o.originalEvent) this._birak();
    };
    this.map.on('dragstart', birak);
    this.map.on('zoomstart', birak);
    // Araba yürürken her kare kamerayı biz oynattığımız için sürüklemeyi ayrıca da izleriz: harita elden kaçmasın
    const y = this.map.getCanvasContainer();
    let bx = 0, by = 0, basili = 0;
    this._dokun = o => {
      if (!this.buyukmu || !this.takip && !this.donus) return;
      if (o.type === 'pointerdown') {
        basili++;
        if (basili > 1) this._birak();
        bx = o.clientX;
        by = o.clientY;
      } else if (o.type === 'pointermove') {
        if (basili > 0 && Math.hypot(o.clientX - bx, o.clientY - by) > 10) this._birak();
      } else if (o.type === 'wheel' || o.type === 'dblclick') {
        this._birak();
      }
    };
    this._birakti = () => {
      basili = Math.max(0, basili - 1);
    };
    for (const t of ['pointerdown', 'pointermove', 'wheel', 'dblclick']) y.addEventListener(t, this._dokun, {passive: true});
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) y.addEventListener(t, this._birakti, {passive: true});
  }

  // ------------------------------------------------------------------ yerleşim

  /** Arabanın yeri daha gelmediyse haritanın açık kısmında bütün Türkiye durur. */
  _turkiye() {
    return Math.log(Math.max(240, this.kutu.clientWidth) * 360 / (512 * 20.5)) / Math.LN2;
  }

  _hareket(b) {
    for (const a of ['dragPan', 'scrollZoom', 'touchZoomRotate', 'doubleClickZoom', 'boxZoom', 'keyboard']) {
      const h = this.map[a];
      if (!h) continue;
      if (b) h.enable();
      else h.disable();
    }
    if (b) {
      if (this.map.touchZoomRotate && this.map.touchZoomRotate.disableRotation) this.map.touchZoomRotate.disableRotation();
      if (this.map.keyboard && this.map.keyboard.disableRotation) this.map.keyboard.disableRotation();
    }
  }

  /** Haritanın görünen kısmı: üstte başlık, altta yazışma ya da bilgi paneli (piksel). */
  pay(ust, alt) {
    if (ust === this.ustPay && alt === this.altPay) return;
    this.ustPay = ust;
    this.altPay = alt;
    // Harita verisinin sahibini yazan küçük düğme panelin hemen üstünde dursun
    this.kutu.style.setProperty('--harita-alt', (alt + 8) + 'px');
    this._kamera();
  }

  _paylar() {
    // Klavye açıkken görünen kısım çok daralabilir: paylar haritadan büyük olmasın
    const h = this.kutu.clientHeight, ust = Math.min(this.ustPay, Math.max(0, h - 60)), alt = Math.max(0, Math.min(this.altPay, h - ust - 60));
    return {top: ust, bottom: alt, left: 0, right: 0};
  }

  /** Harita kutusunun boyu değişti. */
  boyut() {
    if (this.bitti) return;
    try {
      this.map.resize();
    } catch (e) {
      // harita daha kurulmadı
    }
    this._kamera();
  }

  /** Büyük haritada kaydırılıp yakınlaştırılabilir; küçükte hep arabayı izler. */
  buyuk(x) {
    this.buyukmu = x;
    this._hareket(x);
    if (!x) this.ortala(false);
  }

  /** Sayfa arkaya gidince çizim durur, öne gelince sürer. */
  gorunur(b) {
    if (this.acik === b) return;
    this.acik = b;
    if (b) {
      // Arkadayken gelen son yer hemen gösterilir
      if (this.son != null) {
        this.e = this.e0 = this.e1;
        this.b = this.b0 = this.b1;
        this.yon = this.yonHedef;
        this.sure = 0;
        this._isaretCiz();
        this._kamera();
        this._izCiz();
      }
      this._baslat();
    } else {
      cancelAnimationFrame(this.kare);
      clearTimeout(this.bekleyen);
      this.kare = 0;
    }
  }

  // ------------------------------------------------------------------ kamera

  _birak() {
    if (this.donus) {
      // Arabaya dönerken harita yeniden ele alındı
      this.donus = false;
      this.iz.takip(false);
      return;
    }
    if (!this.takip || this.son == null) return;
    this.takip = false;
    this.iz.takip(false);
  }

  _zumSec() {
    const h = this.son == null ? 0 : this.son.hiz;
    return h > 24 ? 14.4 : h > 15 ? 15.1 : 15.7;
  }

  _konumla(z) {
    return {center: [this.b, this.e], zoom: z, bearing: 0, pitch: 0, padding: this._paylar()};
  }

  _kamera() {
    if (this.bitti || this.kutu.clientHeight === 0) return;
    try {
      if (this.son == null) {
        this.map.jumpTo({center: TURKIYE, zoom: this._turkiye(), bearing: 0, pitch: 0, padding: this._paylar()});
        return;
      }
      if (!this.takip) return;
      this.map.jumpTo(this._konumla(this.zum));
    } catch (e) {
      // harita o anda yenileniyor: bir sonraki karede yerine gelir
    }
  }

  /** Harita yeniden arabayı izler. */
  _izle(z) {
    this.takip = true;
    this.zum = z;
    this._kamera();
    this._baslat();
  }

  ortala(yumusak) {
    if (this.son == null || this.bitti) return;
    const hedef = this._zumSec();
    if (!this.takip) {
      this.iz.takip(true);
      if (!yumusak) {
        this.donus = false;
        this._izle(hedef);
        return;
      }
      this.donus = true;
      this.map.easeTo({...this._konumla(hedef), duration: 420, essential: true});
      this.map.once('moveend', () => {
        if (!this.donus) return;
        this.donus = false;
        this._izle(hedef);
      });
      return;
    }
    if (!yumusak || Math.abs(hedef - this.zum) < 0.02) {
      this.zum = hedef;
      this._kamera();
      this._baslat();
      return;
    }
    const z = this.zum, t0 = performance.now();
    const adim = t => {
      if (this.bitti || !this.takip) return;
      const o = Math.min(1, (t - t0) / 350);
      this.zum = z + (hedef - z) * o;
      this._kamera();
      if (o < 1) requestAnimationFrame(adim);
    };
    requestAnimationFrame(adim);
  }

  // ------------------------------------------------------------------ araba

  /** Arabanın yeni yeri (köprünün verdiği konum). */
  konum(k) {
    if (this.bitti || k == null) return;
    const z = performance.now(), ilk = this.son == null;
    const yol = ilk ? 0 : uzaklik(this.e, this.b, k.enlem, k.boylam);
    this.son = k;
    this.e0 = this.e;
    this.b0 = this.b;
    this.e1 = k.enlem;
    this.b1 = k.boylam;
    this.yonHedef = k.yon;
    // İki haber arasındaki süre kadar yürür: durup sıçramadan akar
    const ara = z - this.sonGelen;
    this.sonGelen = z;
    if (ilk || yol > 3000 || !this.acik) {
      this.e = this.e0 = this.e1;
      this.b = this.b0 = this.b1;
      this.yon = this.yonHedef;
      this.sure = 0;
      if (ilk) this.zum = this._zumSec();
    } else {
      this.sure = Math.max(500, Math.min(4500, ara));
    }
    this.t0 = z;
    if (this.takip && !ilk && Math.abs(this._zumSec() - this.zum) > 0.3 && !this.buyukmu) this.zum += (this._zumSec() - this.zum) * 0.4;
    this._isaretCiz();
    this._kamera();
    this._izCiz();
    this._baslat();
  }

  /** canli: araba bağlı. Değilse park işareti durur. konumAcik: Saim konum paylaşıyor. */
  hal(canli, konumAcik) {
    if (canli === this.canli && konumAcik === this.konumAcik) return;
    this.canli = canli;
    this.konumAcik = konumAcik;
    this.isaretYon = null;
    this._isaretCiz();
    this._izCiz();
    this._baslat();
  }

  _isaretCiz() {
    const o = this.ogesi;
    o.classList.toggle('canli', this.canli);
    o.classList.toggle('park', !this.canli);
    o.classList.toggle('kapali', !this.konumAcik);
    if (this.son == null) return;
    const y = this.canli ? Math.round(this.yon) : 0;
    if (y !== this.isaretYon) {
      this.isaretYon = y;
      o.querySelector('.ok').setAttribute('transform', 'rotate(' + y + ')');
    }
    const n = this.e.toFixed(7) + ',' + this.b.toFixed(7);
    if (n !== this.isaretKonum) {
      this.isaretKonum = n;
      this.isaret.setLngLat([this.b, this.e]);
    }
    if (!this.isaretEkli) {
      this.isaretEkli = true;
      this.isaret.addTo(this.map);
    }
  }

  _baslat() {
    if (this.kare || !this.acik || this.bitti) return;
    clearTimeout(this.bekleyen);
    this.sonKare = 0;
    this.kare = requestAnimationFrame(z => this._kare(z));
  }

  _kare(z) {
    this.kare = 0;
    if (!this.acik || this.son == null || this.bitti) return;
    try {
      this._kareCiz(z);
    } catch (e) {
      // Beklenmeyen bir harita hatası uygulamayı durdurmasın: günlüğe yazılır, çizim bir sonraki haberde yeniden denenir
      if (this.iz.hata) this.iz.hata('çizim: ' + String(e && e.message || e).substring(0, 160));
    }
  }

  _kareCiz(z) {
    const dt = this.sonKare === 0 ? 0.016 : Math.min(0.1, (z - this.sonKare) / 1000);
    this.sonKare = z;
    const o = this.sure === 0 ? 1 : Math.max(0, Math.min(1, (z - this.t0) / this.sure));
    const ye = this.e0 + (this.e1 - this.e0) * o, yb = this.b0 + (this.b1 - this.b0) * o;
    const d = fark(this.yon, this.yonHedef);
    const dondu = Math.abs(d) > 0.4, yurudu = Math.abs(ye - this.e) + Math.abs(yb - this.b) > 1e-8;
    if (dondu) this.yon += d * Math.min(1, dt * 4);
    this.e = ye;
    this.b = yb;
    this._isaretCiz();
    if (yurudu) {
      this._kamera();
      if (z - this.sonIz > 130) this._izCiz();
    }
    if (z - this.sonSorgu > 2600 && (this.sonCadde === '' || uzaklik(this.e, this.b, this.sorE, this.sorB) > 20)) {
      this.sonSorgu = z;
      this._yerSor();
    }
    if (o < 1 || dondu) {
      this.kare = requestAnimationFrame(t => this._kare(t));
    } else {
      this.bekleyen = setTimeout(() => this._baslat(), 2700);
    }
  }

  /** Arabanın geride bıraktığı yol: yalnız araba açıkken çizilir. */
  _izCiz() {
    if (this.bitti) return;
    let kaynak;
    try {
      kaynak = this.map.getSource('iz');
    } catch (e) {
      return;
    }
    if (!kaynak) return;
    this.sonIz = performance.now();
    const n = [], k = this.son;
    if (k != null && this.canli && k.iz.length > 0) {
      const buraya = uzaklik(this.e, this.b, this.e1, this.b1);
      for (const p of k.iz) {
        // Araba daha oraya varmadıysa izin ucu önünden gitmesin
        if (uzaklik(p[0], p[1], this.e1, this.b1) < buraya) break;
        n.push([p[1], p[0]]);
      }
      n.push([this.b, this.e], [this.b, this.e]);
    }
    const veri = n.length === 0 ? {type: 'FeatureCollection', features: []} : {type: 'FeatureCollection', features: [{type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: n}}]};
    try {
      kaynak.setData(veri);
    } catch (e) {
      // stil yenileniyor
    }
  }

  // ------------------------------------------------------------------ hangi cadde

  _yerSor() {
    if (this.son == null || this.bitti) return;
    let cadde = '', semt = '';
    try {
      if (!this.map.getLayer('yol-adi-sorgu')) return;
      const n = this.map.project([this.b, this.e]), x = n.x, y = n.y, k = 26;
      if (x < 0 || y < 0 || x > this.kutu.clientWidth || y > this.kutu.clientHeight) return;
      this.sorE = this.e;
      this.sorB = this.b;
      // Kavşakta yan sokağın adı çıkmasın: en yakın ve gidiş yönüne uyan yol seçilir
      let iyi = 1e9;
      for (const f of this.map.queryRenderedFeatures([[x - k, y - k], [x + k, y + k]], {layers: ['yol-adi-sorgu']})) {
        const a = ad(f);
        if (a === '') continue;
        const u = this._uzak(f.geometry) - (a === this.sonCadde ? 6 : 0);
        if (u < iyi) {
          iyi = u;
          cadde = a;
        }
      }
      // Semt sık değişmez: bütün ekranı taramak için 150 metre beklenir
      if (this.map.getLayer('semt') && (this.sonSemt === '' || uzaklik(this.e, this.b, this.semtE, this.semtB) > 150)) {
        let en = 1e9;
        for (const f of this.map.queryRenderedFeatures({layers: ['semt']})) {
          if (!f.geometry || f.geometry.type !== 'Point') continue;
          const c = f.geometry.coordinates, u = uzaklik(this.e, this.b, c[1], c[0]);
          if (u < en && u < 1600) {
            en = u;
            semt = ad(f);
            this.semtE = this.e;
            this.semtB = this.b;
          }
        }
      }
    } catch (e) {
      // Harita o anda yenileniyorsa bir sonraki sorguda bulunur
    }
    if (cadde === '') cadde = this.sonCadde;
    if (semt === '') semt = this.sonSemt;
    if (cadde === this.sonCadde && semt === this.sonSemt) return;
    this.sonCadde = cadde;
    this.sonSemt = semt;
    this.iz.yer(cadde, semt);
  }

  /** Arabanın yola uzaklığı (m). Yol gidiş yönüne dikse 25 metre daha uzak sayılır. */
  _uzak(g) {
    let en = 1e9;
    if (!g) return en;
    const my = 111320, mx = my * Math.cos(this.e * Math.PI / 180), ax = Math.sin(this.yon * Math.PI / 180), ay = Math.cos(this.yon * Math.PI / 180);
    const cizgi = l => {
      for (let i = 1; i < l.length; i++) {
        const x1 = (l[i - 1][0] - this.b) * mx, y1 = (l[i - 1][1] - this.e) * my, dx = (l[i][0] - this.b) * mx - x1, dy = (l[i][1] - this.e) * my - y1, u2 = dx * dx + dy * dy;
        if (u2 < 0.01) continue;
        const o = Math.max(0, Math.min(1, -(x1 * dx + y1 * dy) / u2));
        en = Math.min(en, Math.hypot(x1 + dx * o, y1 + dy * o) + 25 * Math.abs(ax * dy - ay * dx) / Math.sqrt(u2));
      }
    };
    if (g.type === 'LineString') cizgi(g.coordinates);
    else if (g.type === 'MultiLineString') g.coordinates.forEach(cizgi);
    return en;
  }

  kapat() {
    this.bitti = true;
    cancelAnimationFrame(this.kare);
    clearTimeout(this.bekleyen);
    clearTimeout(this.kaynakSaat);
    try {
      this.map.remove();
    } catch (e) {
      // zaten kapalı
    }
  }
}
