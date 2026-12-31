// Geçici deneme: gerçek harita kütüphanesi, gerçek harita verisi, uygulamanın kendi harita kodu (harita.js). Araba, Ankara'da herkese açık bir bulvarda yürüyen sanal bir noktadır.
import {kutuphane, Harita} from './harita.js';

const el = id => document.getElementById(id);
const satirlar = [];
function yaz(s) {
  satirlar.push(s);
  el('durum').textContent = satirlar.join('\n');
}

const YOL = [[39.9176, 32.85505], [39.92081, 32.85412], [39.9245, 32.85437], [39.92867, 32.85455], [39.931, 32.8545]];
function uzaklik(a, b) {
  const r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r;
  return Math.sqrt(x * x + y * y) * 6371000;
}

let harita = null, canli = true, konumAcik = true, buyuk = false, i = 0, yer = YOL[0].slice(), iz = [], sayac = null;

function pay() {
  const y = el('yaprak');
  harita.pay(buyuk ? 8 : 40, y.offsetHeight - 4);
}

function adim() {
  if (!canli) return;
  let kalan = 28;
  const once = yer.slice();
  while (kalan > 0 && i + 1 < YOL.length) {
    const u = uzaklik(yer, YOL[i + 1]);
    if (u > kalan) {
      yer = [yer[0] + (YOL[i + 1][0] - yer[0]) * kalan / u, yer[1] + (YOL[i + 1][1] - yer[1]) * kalan / u];
      kalan = 0;
    } else {
      yer = YOL[i + 1].slice();
      i++;
      kalan -= u;
    }
  }
  if (i + 1 >= YOL.length) {
    // Yolun sonu: baştan
    i = 0;
    yer = YOL[0].slice();
    iz = [];
  }
  const yon = (Math.atan2((yer[1] - once[1]) * Math.cos(yer[0] * Math.PI / 180), yer[0] - once[0]) * 180 / Math.PI + 360) % 360;
  iz.push(once);
  if (iz.length > 60) iz.shift();
  harita.konum({enlem: yer[0], boylam: yer[1], hiz: 14, yon, hata: 5, zaman: Date.now(), yolda: true, iz: iz.slice()});
}

async function basla() {
  const t = document.createElement('canvas');
  yaz('WebGL: ' + (t.getContext('webgl2') ? 'var (2)' : t.getContext('webgl') ? 'var (1)' : 'YOK'));
  try {
    const koyu = matchMedia('(prefers-color-scheme: dark)').matches;
    const [ml, stil] = await Promise.all([kutuphane(null), fetch(koyu ? 'harita-koyu.json' : 'harita-acik.json').then(y => y.json())]);
    yaz('Kütüphane yüklendi (özeti tuttu): ' + (ml.getVersion ? ml.getVersion() : '?'));
    harita = new Harita(ml, el('harita'), stil, {
      yer(cadde, semt) {
        el('altBaslik').textContent = (cadde || '?') + (semt ? ', ' + semt : '');
        yaz('Cadde: ' + (cadde || '(yok)') + ' · Semt: ' + (semt || '(yok)'));
      },
      takip(b) {
        yaz(b ? 'Harita arabayı izliyor' : 'İzleme durdu (elle kaydırıldı)');
      },
      hata(s) {
        yaz('HATA: ' + s);
      },
    });
    harita.map.once('load', () => yaz('Harita çizimi yüklendi'));
    harita.map.once('idle', () => yaz('Harita karoları geldi, çizim tamam'));
    pay();
    harita.hal(true, true);
    harita.konum({enlem: yer[0], boylam: yer[1], hiz: 14, yon: 350, hata: 5, zaman: Date.now(), yolda: true, iz: []});
    sayac = setInterval(adim, 2000);
  } catch (e) {
    yaz('OLMADI: ' + (e && e.message || e));
  }
}

el('buyuk').addEventListener('click', () => {
  if (!harita) return;
  buyuk = !buyuk;
  el('ana').classList.toggle('buyuk-deneme', buyuk);
  el('buyuk').textContent = buyuk ? 'Küçük harita' : 'Büyük harita';
  harita.buyuk(buyuk);
  pay();
});
el('park').addEventListener('click', () => {
  if (!harita) return;
  canli = !canli;
  el('park').textContent = canli ? 'Park et' : 'Yola çık';
  el('baslik').textContent = canli ? 'Deneme arabası yolda' : 'Deneme arabası park halinde';
  harita.hal(canli, konumAcik);
});
el('kapali').addEventListener('click', () => {
  if (!harita) return;
  konumAcik = !konumAcik;
  el('kapali').textContent = konumAcik ? 'Konum kapalı' : 'Konum açık';
  harita.hal(canli, konumAcik);
});
el('kaydir').addEventListener('click', () => {
  if (!harita) return;
  // Gerçek sürüklemenin kütüphanede yaptığı: harita elle oynatıldı haberi
  harita._birak();
  harita.map.panBy([90, 60], {duration: 300});
});
el('ortala').addEventListener('click', () => {
  if (harita) harita.ortala(true);
});
new ResizeObserver(() => {
  if (harita) {
    harita.boyut();
    pay();
  }
}).observe(el('yaprak'));
basla();
