/* global console */
// Uji kebijakan database (RLS + trigger) di Postgres sungguhan yang berjalan di Node (PGlite), tanpa jaringan.
// Memuat baseline skema produksi (supabase/baseline) lalu migrasi baru, kemudian menjalankan skenario per peran.
// Pakai: node tests/db/rls.mjs
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sql = (p) => readFileSync(join(root, p), 'utf8');

const MEMBER = '11111111-1111-4111-8111-111111111111'; // disetujui
const NEWBIE = '33333333-3333-4333-8333-333333333333'; // belum disetujui
const ADMIN = '22222222-2222-4222-8222-222222222222';
const MOD = '44444444-4444-4444-8444-444444444444';
const STRANGER = '55555555-5555-4555-8555-555555555555';

const db = new PGlite({ extensions: { pg_trgm } });
const fails = [];
const check = (name, ok, detail = '') => {
  console.log(`[${ok ? 'OK ' : 'GAGAL'}] ${name}${detail ? ' ' + detail : ''}`);
  if (!ok) fails.push(name);
};

// --- skema: stub minimal untuk bagian yang di Supabase disediakan GoTrue/Storage
await db.exec(sql('supabase/baseline/00_roles_and_auth_shim.sql'));
await db.exec(`
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
  CREATE SCHEMA IF NOT EXISTS storage;
  CREATE TABLE IF NOT EXISTS storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  INSERT INTO storage.buckets VALUES ('works','works',true,52428800,NULL) ON CONFLICT DO NOTHING;
`);
await db.exec(sql('supabase/baseline/01_baseline_schema.sql'));

// Data awal dibuat sebagai superuser (seperti keadaan produksi sebelum migrasi).
await db.exec(`
  INSERT INTO auth.users (id, raw_user_meta_data) VALUES
    ('${MEMBER}', '{"username":"member"}'), ('${NEWBIE}', '{"username":"newbie"}'),
    ('${ADMIN}', '{"username":"admin"}'), ('${MOD}', '{"username":"mod"}'), ('${STRANGER}', '{"username":"stranger"}');
  UPDATE public.profiles SET is_approved = true WHERE id IN ('${MEMBER}', '${ADMIN}', '${MOD}', '${STRANGER}');
  UPDATE public.profiles SET role = 'admin' WHERE id = '${ADMIN}';
  UPDATE public.profiles SET role = 'moderator' WHERE id = '${MOD}';
  INSERT INTO public.works (id, title, author_id, type, tags) VALUES
    ('aaaaaaaa-0000-4000-8000-000000000001', 'Karya lama anggota', '${MEMBER}', 'image', NULL),
    ('aaaaaaaa-0000-4000-8000-000000000002', 'Karya 001', NULL, 'image', ARRAY['katalog-ig']);
`);

await db.exec(sql('supabase/migrations/20261209_works_moderation.sql'));
// Idempotent: menjalankan ulang tidak boleh gagal.
await db.exec(sql('supabase/migrations/20261209_works_moderation.sql'));
check('migrasi idempotent (dijalankan dua kali tanpa galat)', true);

// --- helper: jalankan kueri sebagai peran tertentu, dalam transaksi yang selalu di-rollback
async function as(uid, fn) {
  const role = uid ? 'authenticated' : 'anon';
  const claims = uid ? JSON.stringify({ sub: uid, role }) : JSON.stringify({ role });
  return db.transaction(async (tx) => {
    await tx.query(`SELECT set_config('request.jwt.claims', $1, true)`, [claims]);
    await tx.exec(`SET LOCAL ROLE ${role}`);
    try {
      return await fn(tx);
    } finally {
      await tx.rollback();
    }
  }).catch((e) => {
    if (e?.message?.includes('rollback') || e?.message?.includes('Transaction')) return undefined;
    throw e;
  });
}

// Menangkap hasil di dalam transaksi yang di-rollback.
async function run(uid, fn) {
  let out;
  await as(uid, async (tx) => {
    try {
      out = { ok: true, value: await fn(tx) };
    } catch (e) {
      out = { ok: false, error: e.message };
    }
  });
  return out;
}

const titles = (r) => r.rows.map((x) => x.title).sort();
const ins = (title) => (tx) =>
  tx.query(`INSERT INTO public.works (title, author_id, type) VALUES ($1, auth.uid(), 'image') RETURNING status`, [title]).then((r) => r.rows[0].status);

// 1. data lama
{
  const r = await db.query(`SELECT title, status FROM public.works ORDER BY title`);
  check('backfill: semua karya lama menjadi published', r.rows.every((x) => x.status === 'published'), JSON.stringify(r.rows));
}

// 2. anggota disetujui -> published, akun baru -> pending
{
  const a = await run(MEMBER, ins('Baru dari anggota'));
  check('insert anggota disetujui -> published', a.ok && a.value === 'published', JSON.stringify(a));
  const b = await run(NEWBIE, ins('Baru dari akun baru'));
  check('insert akun belum disetujui -> pending', b.ok && b.value === 'pending', JSON.stringify(b));
  const c = await run(NEWBIE, (tx) =>
    tx.query(`INSERT INTO public.works (title, author_id, type, status) VALUES ('Curang', auth.uid(), 'image', 'published') RETURNING status`).then((r) => r.rows[0].status));
  check('akun baru tidak bisa memaksa status published', c.ok && c.value === 'pending', JSON.stringify(c));
  const d = await run(NEWBIE, (tx) => tx.query(`INSERT INTO public.works (title, author_id, type) VALUES ('Atas nama orang', '${MEMBER}', 'image')`));
  check('tidak bisa mengunggah atas nama orang lain', !d.ok, JSON.stringify(d));
  const e = await run(null, (tx) => tx.query(`INSERT INTO public.works (title, type) VALUES ('Anon', 'image')`));
  check('anon tidak bisa mengunggah', !e.ok, JSON.stringify(e));
}

// Siapkan satu karya pending milik akun baru (sebagai superuser, lalu uji visibilitasnya).
await db.exec(`
  INSERT INTO public.works (id, title, author_id, type, status) VALUES
    ('bbbbbbbb-0000-4000-8000-000000000001', 'Pending milik newbie', '${NEWBIE}', 'image', 'pending'),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'Ditolak milik member', '${MEMBER}', 'image', 'rejected');
`);
const PENDING = 'bbbbbbbb-0000-4000-8000-000000000001';
const REJECTED = 'bbbbbbbb-0000-4000-8000-000000000002';

// 3. visibilitas
{
  const anon = await run(null, (tx) => tx.query(`SELECT title FROM public.works`));
  check('anon hanya melihat published', anon.ok && !titles(anon.value).includes('Pending milik newbie') && !titles(anon.value).includes('Ditolak milik member') && titles(anon.value).length === 2, JSON.stringify(anon.ok ? titles(anon.value) : anon));
  const owner = await run(NEWBIE, (tx) => tx.query(`SELECT title FROM public.works WHERE id = '${PENDING}'`));
  check('pemilik melihat karyanya yang pending', owner.ok && owner.value.rows.length === 1);
  const other = await run(STRANGER, (tx) => tx.query(`SELECT title FROM public.works WHERE id = '${PENDING}'`));
  check('anggota lain tidak melihat karya pending orang lain', other.ok && other.value.rows.length === 0);
  const mod = await run(MOD, (tx) => tx.query(`SELECT title FROM public.works`));
  check('moderator melihat semua karya', mod.ok && mod.value.rows.length === 4, mod.ok ? String(mod.value.rows.length) : JSON.stringify(mod));
  const adm = await run(ADMIN, (tx) => tx.query(`SELECT title FROM public.works`));
  check('admin melihat semua karya', adm.ok && adm.value.rows.length === 4);
}

// 4. pemilik tidak bisa menyetujui diri sendiri; edit karya ditolak -> pending lagi
{
  const a = await run(NEWBIE, (tx) => tx.query(`UPDATE public.works SET status = 'published', moderation_note = 'oke' WHERE id = '${PENDING}' RETURNING status, moderation_note`));
  check('pemilik tidak bisa mengubah status sendiri', a.ok && a.value.rows[0]?.status === 'pending' && a.value.rows[0]?.moderation_note === null, JSON.stringify(a.ok ? a.value.rows : a));
  const b = await run(MEMBER, (tx) => tx.query(`UPDATE public.works SET title = 'Diperbaiki' WHERE id = '${REJECTED}' RETURNING status`));
  check('mengedit karya ditolak mengirimnya kembali ke antrean', b.ok && b.value.rows[0]?.status === 'pending', JSON.stringify(b.ok ? b.value.rows : b));
  const c = await run(STRANGER, (tx) => tx.query(`UPDATE public.works SET title = 'Dibajak' WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001' RETURNING id`));
  check('anggota lain tidak bisa mengedit karya orang', c.ok && c.value.rows.length === 0);
}

// 5. moderasi
{
  const a = await run(MOD, (tx) => tx.query(`UPDATE public.works SET status = 'published', moderation_note = 'Lolos' WHERE id = '${PENDING}' RETURNING status, moderated_by, moderated_at`));
  const row = a.ok ? a.value.rows[0] : null;
  check('moderator bisa menyetujui, moderated_by/at terisi', !!row && row.status === 'published' && row.moderated_by === MOD && !!row.moderated_at, JSON.stringify(a.ok ? row : a));
  const b = await run(ADMIN, (tx) => tx.query(`UPDATE public.works SET status = 'rejected', moderation_note = 'Plagiat' WHERE id = '${PENDING}' RETURNING status, moderated_by`));
  check('admin bisa menolak', b.ok && b.value.rows[0]?.status === 'rejected' && b.value.rows[0]?.moderated_by === ADMIN, JSON.stringify(b.ok ? b.value.rows : b));
  const c = await run(STRANGER, (tx) => tx.query(`UPDATE public.works SET status = 'published' WHERE id = '${PENDING}' RETURNING id`));
  check('anggota biasa tidak bisa memoderasi karya orang', c.ok && c.value.rows.length === 0);
  const d = await run(MOD, (tx) => tx.query(`DELETE FROM public.works WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001' RETURNING id`));
  check('moderator tidak bisa menghapus karya orang', d.ok && d.value.rows.length === 0);
}

// 6. hapus karya sendiri
{
  const a = await run(MEMBER, (tx) => tx.query(`DELETE FROM public.works WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001' RETURNING id`));
  check('pemilik bisa menghapus karyanya sendiri', a.ok && a.value.rows.length === 1, JSON.stringify(a));
  const b = await run(STRANGER, (tx) => tx.query(`DELETE FROM public.works WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001' RETURNING id`));
  check('anggota lain tidak bisa menghapus', b.ok && b.value.rows.length === 0);
  const c = await run(null, (tx) => tx.query(`DELETE FROM public.works RETURNING id`));
  check('anon tidak bisa menghapus apa pun', !c.ok || c.value.rows.length === 0);
}

// 7. laporan
{
  const W = 'aaaaaaaa-0000-4000-8000-000000000002';
  const a = await run(STRANGER, async (tx) => {
    await tx.query(`INSERT INTO public.work_reports (work_id, reason, detail) VALUES ($1, 'hak_cipta', 'Ini karya saya')`, [W]);
    const own = await tx.query(`SELECT id FROM public.work_reports`);
    return own.rows.length;
  });
  check('anggota bisa melapor, tapi tidak bisa membaca laporan', a.ok && a.value === 0, JSON.stringify(a));
  const b = await run(STRANGER, async (tx) => {
    await tx.query(`INSERT INTO public.work_reports (work_id, reason) VALUES ($1, 'spam')`, [W]);
    await tx.query(`INSERT INTO public.work_reports (work_id, reason) VALUES ($1, 'spam')`, [W]);
  });
  check('satu orang hanya bisa melapor satu karya sekali', !b.ok, JSON.stringify(b));
  const c = await run(STRANGER, (tx) => tx.query(`INSERT INTO public.work_reports (work_id, reason, reporter_id) VALUES ($1, 'spam', '${MEMBER}')`, [W]));
  check('tidak bisa melapor atas nama orang lain', !c.ok);
  const d = await run(STRANGER, (tx) => tx.query(`INSERT INTO public.work_reports (work_id, reason, status) VALUES ($1, 'spam', 'resolved')`, [W]));
  check('pelapor tidak bisa menandai laporan selesai', !d.ok);
  const e = await run(null, (tx) => tx.query(`INSERT INTO public.work_reports (work_id, reason) VALUES ($1, 'spam')`, [W]));
  check('anon tidak bisa melapor', !e.ok);
  const f = await run(STRANGER, (tx) => tx.query(`INSERT INTO public.work_reports (work_id, reason) VALUES ($1, 'ngawur')`, [W]));
  check('alasan laporan dibatasi daftar', !f.ok);
  await db.query(`INSERT INTO public.work_reports (work_id, reporter_id, reason) VALUES ($1, $2, 'spam')`, [W, STRANGER]);
  const g = await run(MOD, (tx) => tx.query(`UPDATE public.work_reports SET status = 'resolved' RETURNING id`));
  check('moderator bisa membaca dan menyelesaikan laporan', g.ok && g.value.rows.length === 1, JSON.stringify(g.ok ? g.value.rows : g));
}

// 8. impor tanpa JWT (service role) memakai status yang dikirim; bawaannya pending
{
  const r = await db.query(`INSERT INTO public.works (title, type) VALUES ('Impor tanpa status', 'image') RETURNING status`);
  check('insert tanpa JWT tanpa status -> pending (aman bawaan)', r.rows[0].status === 'pending');
  const s = await db.query(`INSERT INTO public.works (title, type, status) VALUES ('Impor', 'image', 'published') RETURNING status`);
  check('insert tanpa JWT dengan status published -> published', s.rows[0].status === 'published');
}

// 9. storage
{
  const r = await db.query(`SELECT allowed_mime_types FROM storage.buckets WHERE id = 'works'`);
  const types = r.rows[0].allowed_mime_types ?? [];
  check('bucket works dibatasi ke gambar/video, tanpa SVG/HTML',
    types.includes('image/webp') && types.includes('video/mp4') && !types.some((t) => /svg|html|\*/.test(t)), JSON.stringify(types));
}

await db.close();
console.log('\nHASIL:', fails.length ? 'GAGAL: ' + fails.join('; ') : 'LOLOS');
process.exitCode = fails.length ? 1 : 0;
