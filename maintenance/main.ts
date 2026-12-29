import { inject } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { EDISI, ikonSvg, tandaSvg } from './tanda';
import { halamanDituju, kabarKoding } from './jadwal';
import type { Brankas } from './brankas';
import { ambilKarya, type Karya } from './karya';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const akar = document.documentElement;
const tenang = () => akar.classList.contains('tenang');

const pecah = (el: Element, per: 'huruf' | 'kata'): HTMLElement[] => {
  const teks = el.textContent ?? '';
  el.textContent = '';
  return (per === 'huruf' ? [...teks] : teks.split(/(\s+)/)).flatMap((t) => {
    if (!t.trim()) {
      el.append(t);
      return [];
    }
    const i = document.createElement('i');
    i.textContent = t;
    el.append(i);
    return [i];
  });
};

/* ---------- Isi yang bergantung waktu dan alamat ---------- */
document.querySelectorAll('[data-tanda]').forEach((e) => (e.innerHTML = tandaSvg()));

const dituju = halamanDituju(window.location.pathname);
if (dituju !== null) {
  $('dituju').textContent = dituju ? `Halaman ${dituju} yang kamu tuju juga ikut dikunci. ` : 'Halaman yang kamu tuju juga ikut dikunci. ';
  $('dituju').hidden = false;
}
const kabar = kabarKoding(Date.now());
$('kabar').textContent = kabar.isi;
$('tombol-koding').textContent = kabar.tombol;

$('rak').innerHTML = EDISI.map(
  (e) =>
    `<li><a style="--c:${e.warna}" href="https://www.instagram.com/${e.handle}/" aria-label="${e.nama} di Instagram, @${e.handle}">${ikonSvg(e)}<span aria-hidden="true"><b>${e.nama}</b><small>@${e.handle}</small></span></a></li>`,
).join('');

/* ---------- Judul: huruf terjepit saat pintu membanting, melebar di dekat kursor ---------- */
const huruf = Array.from($('judul').children).flatMap((s) => pecah(s, 'huruf'));
huruf.forEach((h) => h.setAttribute('aria-hidden', 'true'));
const lebar = huruf.map(() => ({ x: 100, v: 0 }));
const banting = () => {
  if (tenang()) return;
  lebar.forEach((l, i) => (l.v = -9 - (i % 13) * 0.35));
};

const hurufKaki = pecah($('wordmark'), 'huruf');
const lebarKaki = hurufKaki.map(() => 0);
const kata = pecah(document.querySelector('.visi p')!, 'kata');
const misi = Array.from(document.querySelectorAll<HTMLElement>('#misi li'));
const nMisi = misi.map(() => -1);

/* ---------- Brankas ---------- */
let brankas: Brankas | null = null;
let terbuka = false;
const petunjuk = $('petunjuk');
const PETUNJUK = petunjuk.textContent ?? '';
const petunjukAwal = () => (tenang() ? 'Putar gagangnya untuk mengintip.' : PETUNJUK);
const tombolIntip = $<HTMLButtonElement>('intip');
let bautLalu = -1;
let siapDiputar = false;
let totalKarya = 0;

const labelKarya = $('label-karya');
let karyaAktif: string | null = null;
const tampilkanKarya = (k: Karya | null) => {
  if ((k?.id ?? null) === karyaAktif) return;
  karyaAktif = k?.id ?? null;
  labelKarya.hidden = true;
  if (!k) return;
  labelKarya.style.setProperty('--c', k.warna);
  labelKarya.querySelector('b')!.textContent = `@${k.kreator}`;
  labelKarya.querySelector('small')!.textContent = `Edisi ${k.edisi}`;
  const a = labelKarya.querySelector('a')!;
  a.hidden = !k.tautan;
  if (k.tautan) a.href = k.tautan;
  void labelKarya.offsetWidth; // mulai ulang animasi masuk
  labelKarya.hidden = false;
};

const mulaiBrankas = async () => {
  try {
    const karya = ambilKarya(); // jalan bersamaan dengan unduhan three.js
    const [{ buatBrankas }] = await Promise.all([
      import('./brankas'),
      Promise.race([Promise.all([document.fonts.load('800 74px Archivo'), document.fonts.load('600 38px Archivo')]), new Promise((r) => setTimeout(r, 1500))]),
    ]);
    brankas = buatBrankas({
      kanvas: $<HTMLCanvasElement>('kanvas'),
      tenang,
      atasJudul: () => $('judul').offsetTop,
      kananTeks: () => {
        const b = pembuka.querySelector<HTMLElement>('.bawah')!;
        return b.offsetLeft + b.offsetWidth;
      },
      onBanting: () => {
        banting();
        window.setTimeout(() => (siapDiputar = true), 1400);
      },
      onBaut: (n) => {
        if (n === bautLalu) return;
        const naik = n > bautLalu;
        bautLalu = n;
        if (!siapDiputar || terbuka) return;
        petunjuk.textContent = n === 0 ? petunjukAwal() : naik ? `${EDISI[n - 1].nama} terbuka, ${n} dari 7 baut.` : `${n} dari 7 baut masih terbuka.`;
        if (naik && 'vibrate' in navigator) navigator.vibrate(12);
      },
      onIntip: (b) => {
        terbuka = b;
        tombolIntip.textContent = b ? 'Kunci lagi' : 'Intip isi brankas';
        tombolIntip.setAttribute('aria-pressed', String(b));
        petunjuk.textContent = b ? (totalKarya ? `${totalKarya} karya member menunggu di dalam. Pilih satu.` : 'Karya member menunggu di dalam.') : petunjukAwal();
      },
      onPilih: tampilkanKarya,
      onKarya: (n) => (totalKarya = n),
      karya,
    });
    akar.classList.add('siap');
    ukur();
  } catch (e) {
    console.warn('Brankas 3D tidak bisa dimuat, memakai gambar diam.', e);
    akar.classList.add('tanpa-3d');
    tombolIntip.hidden = true;
    petunjuk.hidden = true;
  }
};
tombolIntip.addEventListener('click', () => {
  siapDiputar = true;
  brankas?.intip(!terbuka);
});

/* ---------- Gulir ---------- */
const adegan = document.querySelector<HTMLElement>('.brankas')!;
const pembuka = $('pembuka');
const visi = $('visi');
let p = 0;
function ukur() {
  if (tenang()) {
    p = 0;
    [pembuka, visi, ...Array.from(pembuka.children as HTMLCollectionOf<HTMLElement>)].forEach((el) => (el.style.cssText = ''));
    brankas?.gulir(0);
    return;
  }
  const r = adegan.getBoundingClientRect();
  p = clamp(-r.top / (r.height - window.innerHeight));
  brankas?.gulir(p);
  const keluar = clamp(p / 0.09);
  // Diterapkan ke tiap anak, bukan ke pembungkusnya: pembungkus yang transparan membuat konteks tumpukan
  // baru dan mix-blend-mode judul tidak lagi melihat brankas di belakangnya.
  Array.from(pembuka.children as HTMLCollectionOf<HTMLElement>).forEach((el, i) => {
    el.style.opacity = String(1 - keluar);
    el.style.transform = `translateY(${-keluar * (110 - i * 35)}px)`;
  });
  pembuka.style.visibility = keluar >= 1 ? 'hidden' : 'visible';
  // Tanpa WebGL, visi tetap bisa dibaca di atas latar gelap.
  const datang = clamp((p - 0.7) / 0.05);
  visi.style.visibility = datang > 0 ? 'visible' : 'hidden';
  visi.style.opacity = String(datang);
  if (akar.classList.contains('tanpa-3d')) visi.style.background = '#0E0E0F';
  kata.forEach((k, i) => k.style.setProperty('--n', clamp((p - 0.735 - (i / kata.length) * 0.17) / 0.035).toFixed(3)));
}
window.addEventListener('scroll', ukur, { passive: true });
// Kepala menyingkir saat dibaca turun, kembali saat digulir naik.
const kepala = document.querySelector<HTMLElement>('.kepala')!;
let yLalu = window.scrollY;
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  if (Math.abs(y - yLalu) < 6) return;
  kepala.classList.toggle('sembunyi', y > yLalu && y > window.innerHeight * 0.4);
  yLalu = y;
}, { passive: true });
kepala.addEventListener('focusin', () => kepala.classList.remove('sembunyi'));
window.addEventListener('resize', ukur);

/* ---------- Satu gelung untuk huruf, misi, dan wordmark ---------- */
const kursor = { x: -9999, y: -9999, ada: false };
window.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  kursor.x = e.clientX;
  kursor.y = e.clientY;
  kursor.ada = true;
});
document.addEventListener('pointerleave', () => (kursor.ada = false));
let kakiTampak = false;
let misiTampak = false;
new IntersectionObserver((e) => (kakiTampak = e[0].isIntersecting)).observe($('wordmark'));
new IntersectionObserver((e) => (misiTampak = e[0].isIntersecting)).observe($('misi'));
let misiSorot = -1;
misi.forEach((li, i) => {
  li.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && (misiSorot = i));
  li.addEventListener('pointerleave', () => (misiSorot = -1));
});

const dekat = (el: HTMLElement, jarak: number) => {
  if (!kursor.ada) return 0;
  const b = el.getBoundingClientRect();
  return clamp(1 - Math.hypot(kursor.x - (b.left + b.width / 2), (kursor.y - (b.top + b.height / 2)) * 0.8) / jarak);
};

const gelung = () => {
  requestAnimationFrame(gelung);
  if (tenang() || document.hidden) return;
  if (p < 0.09) {
    // Baca semua posisi dulu, baru tulis, supaya tata letak tidak dihitung berulang.
    const d = huruf.map((h) => dekat(h, 260));
    huruf.forEach((h, i) => {
      const l = lebar[i];
      l.v += (100 + d[i] * 20 - l.x) * 0.09;
      l.v *= 0.76;
      const x = clamp(l.x + l.v, 62, 125);
      if (Math.abs(x - l.x) > 0.02) h.style.setProperty('--w', `${x.toFixed(1)}%`);
      l.x = x;
    });
  }
  if (misiTampak) {
    const kotak = misi.map((m) => m.getBoundingClientRect());
    const garis = window.innerHeight * 0.52;
    misi.forEach((m, i) => {
      const jauh = Math.abs(kotak[i].top + kotak[i].height / 2 - garis) / (window.innerHeight * 0.2);
      const tuju = misiSorot >= 0 ? (misiSorot === i ? 1 : 0) : clamp(1.12 - jauh);
      const n = nMisi[i] < 0 ? tuju : nMisi[i] + (tuju - nMisi[i]) * 0.16;
      if (Math.abs(n - nMisi[i]) > 0.001) m.style.setProperty('--n', n.toFixed(3));
      nMisi[i] = n;
    });
  }
  if (kakiTampak) {
    const d = hurufKaki.map((h) => dekat(h, 340));
    hurufKaki.forEach((h, i) => {
      lebarKaki[i] += (d[i] - lebarKaki[i]) * 0.12;
      h.style.fontWeight = String(Math.round(640 + lebarKaki[i] * 260));
      h.style.fontStretch = `${(88 + lebarKaki[i] * 26).toFixed(1)}%`;
    });
  }
};
requestAnimationFrame(gelung);

/* ---------- Laci ---------- */
const laci = Array.from(document.querySelectorAll<HTMLElement>('.laci'));
laci.forEach((l) => {
  const b = l.querySelector('button')!;
  b.addEventListener('click', () => {
    const buka = !l.classList.contains('buka');
    laci.forEach((x) => {
      const ini = x === l && buka;
      x.classList.toggle('buka', ini);
      x.querySelector('button')!.setAttribute('aria-expanded', String(ini));
    });
  });
});

const ramai = $<HTMLInputElement>('ramai');
const aturRamai = () => $('peraga-ramai').style.setProperty('--t', String(Number(ramai.value) / 100));
ramai.addEventListener('input', aturRamai);
aturRamai();

/** Warna paling hidup di gambar: rata-rata piksel yang dibobot kejenuhannya. */
function warnaKarya(img: HTMLImageElement): [number, number, number] {
  const c = document.createElement('canvas');
  c.width = c.height = 40;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, 40, 40);
  const d = g.getImageData(0, 0, 40, 40).data;
  let [r, gr, b, w] = [0, 0, 0, 0.001];
  for (let i = 0; i < d.length; i += 4) {
    const bobot = ((Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 255) ** 2;
    r += d[i] * bobot;
    gr += d[i + 1] * bobot;
    b += d[i + 2] * bobot;
    w += bobot;
  }
  return [r / w, gr / w, b / w];
}
const pilihanWarna = Array.from($('peraga-warna').querySelectorAll('button'));
pilihanWarna.forEach((b) =>
  b.addEventListener('click', () => {
    const lepas = b.getAttribute('aria-pressed') === 'true';
    pilihanWarna.forEach((x) => x.setAttribute('aria-pressed', String(x === b && !lepas)));
    const dalam = b.closest<HTMLElement>('.dalam')!;
    const img = b.querySelector('img')!;
    if (lepas || !img.complete || !img.naturalWidth) {
      dalam.style.cssText = '';
      return;
    }
    const w = warnaKarya(img);
    const [r, g, bl] = w.map((x) => ((x /= 255), x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    const terang = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    dalam.style.setProperty('--latar', `rgb(${w.map(Math.round).join(' ')})`);
    dalam.style.setProperty('--teks', terang > 0.179 ? '#0E0E0F' : '#FFFFFF');
  }),
);

$('tukar').addEventListener('click', (e) => {
  const nyala = $('peraga-kredit').classList.toggle('tukar');
  const b = e.currentTarget as HTMLElement;
  b.setAttribute('aria-pressed', String(nyala));
  b.textContent = nyala ? 'Balikkan lagi' : 'Tukar suka dengan nama';
});

/* ---------- Hemat gerak ---------- */
const saklar = $('saklar');
const aturTenang = (nyala: boolean) => {
  const jangkar = saklar.getBoundingClientRect().top;
  akar.classList.toggle('tenang', nyala);
  saklar.setAttribute('aria-checked', String(nyala));
  $('ket-saklar').textContent = nyala ? 'Animasi berhenti. Semua isi halaman tetap sama.' : 'Saklar ini sungguhan. Nyalakan, dan semua animasi di halaman ini berhenti.';
  // Adegan brankas memendek atau memanjang; jaga saklar tetap di tempatnya di layar.
  if (window.scrollY > 0) window.scrollBy({ top: saklar.getBoundingClientRect().top - jangkar, behavior: 'instant' });
  if (!terbuka) petunjuk.textContent = petunjukAwal();
  ukur();
  brankas?.segarkan();
};
const hematSistem = window.matchMedia('(prefers-reduced-motion: reduce)');
if (hematSistem.matches) aturTenang(true);
hematSistem.addEventListener('change', (e) => aturTenang(e.matches));
saklar.addEventListener('click', () => aturTenang(!tenang()));

/* ---------- Piksel 0 jadi 1 ---------- */
const NOL = ['.0000.', '00..00', '00..00', '00.000', '000.00', '00..00', '00..00', '.0000.'];
const SATU = ['..00..', '.000..', '0000..', '..00..', '..00..', '..00..', '..00..', '000000'];
const piksel = $<HTMLCanvasElement>('piksel');
const mulaiPiksel = () => {
  const g = piksel.getContext('2d')!;
  const BAGI = 3; // tiap piksel besar dipecah 3x3 supaya hamburannya halus
  const titik = (peta: string[]) =>
    peta.flatMap((baris, y) => [...baris].flatMap((c, x) => (c === '0' ? Array.from({ length: BAGI * BAGI }, (_, k) => ({ x: x * BAGI + (k % BAGI), y: y * BAGI + Math.floor(k / BAGI) })) : [])));
  const nol = titik(NOL);
  const satu = titik(SATU);
  const n = Math.max(nol.length, satu.length);
  const butir = Array.from({ length: n }, (_, i) => ({ x: 9 + Math.cos(i) * 14, y: 12 + Math.sin(i * 1.7) * 14, vx: 0, vy: 0 }));
  let angka = 0;
  let tampak = false;
  let raf = 0;
  const jari = { x: -99, y: -99 };
  let ganti = performance.now();
  const ukuran = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    piksel.width = piksel.clientWidth * dpr;
    piksel.height = piksel.clientHeight * dpr;
  };
  const lukis = () => {
    const [W, H] = [piksel.width, piksel.height];
    const s = Math.floor(Math.min(W / 23, H / 29));
    const [ox, oy] = [(W - s * 18) / 2, (H - s * 24) / 2];
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#06201E';
    butir.forEach((b) => g.fillRect(Math.round(ox + b.x * s + s * 0.6), Math.round(oy + b.y * s + s * 0.6), s + 1, s + 1));
    butir.forEach((b) => {
      const laju = Math.abs(b.vx) + Math.abs(b.vy);
      g.fillStyle = laju > 0.32 ? '#FF9BD2' : laju > 0.1 ? '#19D49B' : '#EAFBF3';
      g.fillRect(Math.round(ox + b.x * s), Math.round(oy + b.y * s), s + 1, s + 1);
    });
    return { s, ox, oy };
  };
  let tata = { s: 1, ox: 0, oy: 0 };
  const langkah = (now: number) => {
    raf = 0;
    if (!tampak) return;
    const peta = angka ? satu : nol;
    if (tenang()) {
      butir.forEach((b, i) => Object.assign(b, satu[i % satu.length], { vx: 0, vy: 0 }));
      lukis();
      return;
    }
    if (now - ganti > 3400) {
      ganti = now;
      angka = 1 - angka;
    }
    butir.forEach((b, i) => {
      const t = peta[i % peta.length];
      b.vx += (t.x - b.x) * 0.045;
      b.vy += (t.y - b.y) * 0.045;
      const dx = b.x - jari.x;
      const dy = b.y - jari.y;
      const d = Math.hypot(dx, dy);
      if (d < 5) {
        b.vx += (dx / (d + 0.4)) * (5 - d) * 0.13;
        b.vy += (dy / (d + 0.4)) * (5 - d) * 0.13;
      }
      b.vx *= 0.8;
      b.vy *= 0.8;
      b.x += b.vx;
      b.y += b.vy;
    });
    tata = lukis();
    raf = requestAnimationFrame(langkah);
  };
  const jalan = () => {
    if (!raf) raf = requestAnimationFrame(langkah);
  };
  piksel.addEventListener('pointermove', (e) => {
    const b = piksel.getBoundingClientRect();
    const k = piksel.width / b.width;
    jari.x = ((e.clientX - b.left) * k - tata.ox) / tata.s;
    jari.y = ((e.clientY - b.top) * k - tata.oy) / tata.s;
  });
  piksel.addEventListener('pointerleave', () => (jari.x = jari.y = -99));
  $('tombol-koding').addEventListener('pointerenter', () => {
    angka = 1;
    ganti = performance.now();
  });
  new ResizeObserver(() => {
    ukuran();
    jalan();
  }).observe(piksel);
  new IntersectionObserver((e) => {
    tampak = e[0].isIntersecting;
    if (tampak) jalan();
  }).observe(piksel);
  saklar.addEventListener('click', jalan);
};
mulaiPiksel();

ukur();
void mulaiBrankas();
inject();
injectSpeedInsights();
