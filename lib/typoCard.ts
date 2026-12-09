// Kartu tipografi untuk karya tulisan dan kode, supaya mereka ikut tampil di bola, peta, dan galeri
// (yang menggambar dari satu gambar per karya). Murni: hanya merakit teks SVG, aman diuji di Node.

const W = 400;
const H = 500;

export const escapeXml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c] as string);

/** Pecah judul menjadi baris selebar maksimal `maxChars`, paling banyak `maxLines`; kata terlalu panjang dipotong, sisanya diberi elipsis. */
export const wrapTitle = (title: string, maxChars: number, maxLines: number): string[] => {
  const words = title.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  let cut = false;
  for (let w of words) {
    if (w.length > maxChars) { w = w.slice(0, maxChars - 1) + '…'; }
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
    if (lines.length === maxLines) { cut = true; break; }
  }
  if (!cut && cur) lines.push(cur);
  if (lines.length > maxLines) lines.length = maxLines;
  if (cut || words.join(' ').length > lines.join(' ').length + 1) {
    const last = lines.length - 1;
    if (last >= 0 && !lines[last].endsWith('…')) lines[last] = lines[last].slice(0, Math.max(1, maxChars - 1)).replace(/[\s.,;:!?-]+$/, '') + '…';
  }
  return lines;
};

export type TypoKind = 'tulis' | 'kode';

/** Data URI SVG 400x500: judul besar di atas warna edisi. Font memakai tumpukan sistem karena gambar SVG tidak bisa memuat font web. */
export const typoCard = (title: string, kind: TypoKind): string => {
  const t = title.trim() || 'Tanpa judul';
  const size = t.length <= 18 ? 60 : t.length <= 40 ? 46 : 36;
  const maxChars = Math.max(6, Math.floor(336 / (size * 0.68)));
  const lines = wrapTitle(t, maxChars, 6);
  const dark = kind === 'kode';
  const bg = dark ? '#0E0E0F' : '#FFE98A';
  const fg = dark ? '#EDEDEB' : '#0E0E0F';
  const accent = dark ? '#FFE98A' : '#0E0E0F';
  const label = dark ? '</> koding' : '(karya tulis)';
  const mono = "ui-monospace,'JetBrains Mono',Consolas,monospace";
  const sans = "Archivo,'Helvetica Neue',Arial,sans-serif";
  const lh = size * 1.08;
  const y0 = H - 64 - (lines.length - 1) * lh;
  const text = lines.map((l, i) => `<text x="32" y="${(y0 + i * lh).toFixed(1)}" font-family="${sans}" font-weight="800" font-size="${size}" letter-spacing="-1.5" fill="${fg}">${escapeXml(l)}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${bg}"/><rect x="32" y="32" width="${W - 64}" height="3" fill="${accent}"/><text x="32" y="64" font-family="${mono}" font-size="14" fill="${fg}">${escapeXml(label)}</text>${text}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};
