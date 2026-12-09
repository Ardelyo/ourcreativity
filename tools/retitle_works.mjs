// Ganti judul bernomor ("Karya 001") pada karya kurasi Instagram dengan judul asli, dari berkas CSV buatan pengurus.
//
// Format CSV (baris pertama = header), kolom pertama tautan post Instagram sumbernya (sama dengan kolom works.link),
// kolom kedua judul baru. Pakai tanda kutip ganda bila judul memuat koma:
//   link,judul
//   https://www.instagram.com/p/AbC123/,"Poster Hari Kemerdekaan, edisi 2"
//
// Pakai (PowerShell), dari akar repo:
//   $env:SUPABASE_URL="https://<ref>.supabase.co"
//   $env:SUPABASE_SERVICE_ROLE_KEY="<kunci service_role>"   # JANGAN ditempel ke chat atau di-commit
//   node tools/retitle_works.mjs judul.csv            # simulasi: hanya menampilkan perubahan
//   node tools/retitle_works.mjs judul.csv --apply    # menulis ke database
//
// Hanya karya ber-tag 'katalog-ig' yang bertitel bernomor ("Karya 123") yang diubah; judul lain tidak disentuh.
import { readFile } from 'node:fs/promises';
import { parseCsv } from './csv.mjs';

const file = process.argv[2];
const APPLY = process.argv.includes('--apply');
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
if (!file || file.startsWith('--') || !URL_ || !KEY) {
  console.error('Pakai: node tools/retitle_works.mjs <berkas.csv> [--apply]  (set SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY, lihat komentar di atas berkas ini)');
  process.exit(1);
}
const H = KEY.startsWith('sb_') ? { apikey: KEY } : { apikey: KEY, Authorization: `Bearer ${KEY}` };

const rows = parseCsv((await readFile(file, 'utf8')).replace(/^﻿/, '')).slice(1)
  .map(([link, judul]) => ({ link: (link || '').trim(), judul: (judul || '').replace(/\s+/g, ' ').trim() }))
  .filter((r) => r.link && r.judul && r.judul.length <= 120);
console.log(`${rows.length} baris valid di CSV. Mode: ${APPLY ? 'TERAPKAN' : 'simulasi'}`);

let changed = 0, skipped = 0, missing = 0;
for (const r of rows) {
  const q = `${URL_}/rest/v1/works?select=id,title,tags&link=eq.${encodeURIComponent(r.link)}`;
  const res = await fetch(q, { headers: H });
  if (!res.ok) throw new Error(`baca ${r.link}: ${res.status} ${await res.text()}`);
  const found = await res.json();
  if (!found.length) { missing++; console.log(`  tidak ada karya untuk ${r.link}`); continue; }
  for (const w of found) {
    const numbered = /^Karya\s+\d+$/i.test((w.title || '').trim());
    if (!w.tags?.includes('katalog-ig') || !numbered) { skipped++; continue; }
    console.log(`  ${w.title}  ->  ${r.judul}`);
    if (APPLY) {
      const u = await fetch(`${URL_}/rest/v1/works?id=eq.${w.id}`, { method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ title: r.judul }) });
      if (!u.ok) throw new Error(`ubah ${w.id}: ${u.status} ${await u.text()}`);
    }
    changed++;
  }
}
console.log(`${APPLY ? 'Diubah' : 'Akan diubah'}: ${changed}. Dilewati (bukan kurasi/judul sudah asli): ${skipped}. Tautan tak ditemukan: ${missing}.`);
if (!APPLY) console.log('Simulasi selesai. Jalankan lagi dengan --apply.');
