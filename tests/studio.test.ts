import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newDraft, problemsOf, checkMediaFile, youtubeIdOf, parseTags, divisionsFor, workTypeOf, fromLegacyDraft, loadDrafts, saveDrafts, isBlank, wordCount, upsertDraft, DRAFT_KEY, LEGACY_DRAFT_KEY, relativeTime, countObjects } from '../lib/studio';

const R = { hasMedia: false, canvasObjects: 0 };

test('youtubeIdOf menerima bentuk tautan umum dan menolak yang lain', () => {
  assert.equal(youtubeIdOf('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeIdOf('https://youtu.be/dQw4w9WgXcQ?t=3'), 'dQw4w9WgXcQ');
  assert.equal(youtubeIdOf('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeIdOf('https://example.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(youtubeIdOf('bukan tautan'), null);
});

test('checkMediaFile cocok dengan allowlist bucket dan batas ukuran', () => {
  assert.deepEqual(checkMediaFile({ name: 'a.jpg', type: 'image/jpeg', size: 1e6 }), { ok: true, kind: 'image' });
  assert.deepEqual(checkMediaFile({ name: 'a.mp4', type: 'video/mp4', size: 10e6 }), { ok: true, kind: 'video' });
  assert.equal(checkMediaFile({ name: 'a.svg', type: 'image/svg+xml', size: 100 }).ok, false);
  assert.equal(checkMediaFile({ name: 'a.html', type: 'text/html', size: 100 }).ok, false);
  assert.equal(checkMediaFile({ name: 'a.mp4', type: 'video/mp4', size: 51 * 1024 * 1024 }).ok, false);
  assert.equal(checkMediaFile({ name: 'a.png', type: 'image/png', size: 16 * 1024 * 1024 }).ok, false);
  assert.match(checkMediaFile({ name: 'x', type: '', size: 1 }).error ?? '', /tidak didukung/);
});

test('problemsOf: judul, isi, dan media per mode', () => {
  const t = newDraft('tulis');
  assert.deepEqual(problemsOf(t, R).map((p) => p.field).sort(), ['content', 'title']);
  t.title = 'Hujan'; t.content = '<p>Hujan turun pelan di atas atap seng.</p>';
  assert.equal(problemsOf(t, R).length, 0);

  const u = newDraft('unggah'); u.title = 'Senja';
  assert.equal(problemsOf(u, R)[0].field, 'media');
  assert.equal(problemsOf(u, { ...R, hasMedia: true }).length, 0);
  u.youtube = 'https://youtu.be/dQw4w9WgXcQ';
  assert.equal(problemsOf(u, R).length, 0);

  const k = newDraft('kanvas'); k.title = 'Poster';
  assert.equal(problemsOf(k, R)[0].field, 'content');
  assert.equal(problemsOf(k, { ...R, canvasObjects: 2 }).length, 0);

  const c = newDraft('kode'); c.title = 'Demo';
  assert.equal(problemsOf(c, R).length, 0);
  c.files[0].content = '';
  assert.equal(problemsOf(c, R)[0].field, 'content');
});

test('problemsOf menolak edisi yang tidak cocok dengan mode', () => {
  const t = newDraft('tulis'); t.title = 'Judul'; t.content = 'satu dua tiga empat lima enam'; t.division = 'video';
  assert.equal(problemsOf(t, R)[0].field, 'division');
});

test('workTypeOf', () => {
  assert.equal(workTypeOf({ mode: 'tulis', division: 'writing' }), 'text');
  assert.equal(workTypeOf({ mode: 'kode', division: 'coding' }), 'code');
  assert.equal(workTypeOf({ mode: 'kanvas', division: 'meme' }), 'meme');
  assert.equal(workTypeOf({ mode: 'kanvas', division: 'graphics' }), 'image');
  assert.equal(workTypeOf({ mode: 'unggah', division: 'video' }, { kind: 'video' }), 'video');
  assert.equal(workTypeOf({ mode: 'unggah', division: 'video' }, { kind: 'youtube' }), 'video');
  assert.equal(workTypeOf({ mode: 'unggah', division: 'photography' }, { kind: 'image' }), 'image');
});

test('divisionsFor tiap mode hanya memberi edisi yang dikenal Katalog', () => {
  for (const m of ['tulis', 'kode', 'kanvas', 'unggah'] as const) assert.ok(divisionsFor(m).length >= 1);
  assert.deepEqual(divisionsFor('tulis').map((d) => d.id), ['writing']);
});

test('parseTags membersihkan, menghapus duplikat, dan membatasi jumlah', () => {
  assert.deepEqual(parseTags('#Puisi, puisi,  Hujan Malam ,,'), ['puisi', 'hujan-malam']);
  assert.equal(parseTags(Array.from({ length: 20 }, (_, i) => `t${i}`).join(',')).length, 8);
});

test('wordCount mengabaikan tag dan spasi', () => {
  assert.equal(wordCount('<p>satu  dua</p><p>tiga&nbsp;empat</p>'), 4);
  assert.equal(wordCount('<p></p>'), 0);
});

test('draf kosong tidak disimpan, draf berisi disimpan, upsert menaruh yang terbaru di depan', () => {
  const store: Record<string, string> = {};
  const st = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } };
  const blank = newDraft('tulis');
  assert.equal(isBlank(blank), true);
  const codeOnly = newDraft('tulis'); codeOnly.files[0].content = '<p>aku menulis kode lalu pindah tab</p>';
  assert.equal(isBlank(codeOnly), false, 'pekerjaan di mode lain tidak boleh hilang');
  const link = newDraft('unggah'); link.youtube = 'https://youtu.be/dQw4w9WgXcQ';
  assert.equal(isBlank(link), false);
  const real = newDraft('tulis'); real.title = 'Halo';
  assert.equal(saveDrafts(st, [blank, real]), true);
  const back = loadDrafts(st);
  assert.equal(back.length, 1);
  assert.equal(back[0].title, 'Halo');
  const edited = { ...real, title: 'Halo 2' };
  assert.deepEqual(upsertDraft([real, blank], edited).map((d) => d.title), ['Halo 2', '']);
});

test('saveDrafts mengembalikan false saat penyimpanan penuh', () => {
  const full = { setItem: () => { throw new Error('QuotaExceededError'); } };
  const d = newDraft('tulis'); d.title = 'x';
  assert.equal(saveDrafts(full, [d]), false);
});

test('loadDrafts memigrasikan draf v2 dan mengabaikan data rusak', () => {
  const legacy = [
    { id: 'a', mode: 'text', title: 'Lama', content: '<p>isi</p>', description: 'd', tags: ['x'], division: 'writing', lastSaved: '2026-01-01T00:00:00.000Z' },
    { id: 'b', mode: 'code', title: 'Kode', codeFiles: [{ id: '1', name: 'index.html', language: 'html', content: '<p>hai</p>', isMain: true }, { id: '2', name: 'a.json', language: 'json', content: '{}' }], division: 'tech', lastSaved: '2026-02-01T00:00:00.000Z' },
    { id: 'c', mode: 'slide', title: 'Slide', division: 'graphics', lastSaved: '2026-03-01T00:00:00.000Z' },
    { nope: true },
  ];
  const store: Record<string, string> = { [LEGACY_DRAFT_KEY]: JSON.stringify(legacy) };
  const got = loadDrafts({ getItem: (k) => store[k] ?? null });
  assert.deepEqual(got.map((d) => d.id), ['c', 'b', 'a']);
  assert.equal(got[1].files.length, 1);
  assert.equal(got[1].division, 'coding');
  assert.equal(got[2].content, '<p>isi</p>');
  assert.equal(got[0].mode, 'kanvas');
  assert.equal(fromLegacyDraft(null), null);
  assert.deepEqual(loadDrafts({ getItem: () => '{bukan json' }), []);
  store[DRAFT_KEY] = '[{"id":"z","mode":"tidak-ada"}]';
  assert.equal(loadDrafts({ getItem: (k) => store[k] ?? null }).length, 3, 'v3 tanpa draf sah jatuh ke v2');
});

test('relativeTime', () => {
  const now = Date.parse('2026-12-09T12:00:00Z');
  assert.equal(relativeTime('2026-12-09T11:59:40Z', now), 'baru saja');
  assert.equal(relativeTime('2026-12-09T11:30:00Z', now), '30 menit lalu');
  assert.equal(relativeTime('2026-12-09T08:00:00Z', now), '4 jam lalu');
  assert.equal(relativeTime('2026-12-06T12:00:00Z', now), '3 hari lalu');
});

test('countObjects menjumlah objek lintas halaman dan menoleransi data rusak', () => {
  assert.equal(countObjects(['', '{"objects":[{},{}]}', '{"objects":[{}]}', '{rusak', '{"tanpa":1}']), 3);
  assert.equal(countObjects([]), 0);
});
