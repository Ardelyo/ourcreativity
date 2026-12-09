import test from 'node:test';
import assert from 'node:assert/strict';
import { validateUsername, authErrorMessage } from '../lib/authErrors';
import { pickImage, isVideoUrl, toPublicWork, ratioFor, formatNo, hashString, edisiOf, isMissingColumn, youtubeId, slideImages } from '../lib/works';

test('pickImage memilih thumbnail, lalu image_url, dan menolak berkas video', () => {
  assert.equal(pickImage({ thumbnail_url: 'https://x/t.jpg', image_url: 'https://x/a.jpg' }), 'https://x/t.jpg');
  assert.equal(pickImage({ thumbnail_url: null, image_url: 'https://x/a.png' }), 'https://x/a.png');
  assert.equal(pickImage({ thumbnail_url: null, image_url: 'https://x/clip.mp4?token=1' }), null);
  assert.equal(pickImage({ thumbnail_url: 'https://x/clip.webm', image_url: 'https://x/a.jpg' }), 'https://x/a.jpg');
  assert.equal(pickImage({ thumbnail_url: ' ', image_url: '' }), null);
});

test('isVideoUrl mengenali ekstensi video dengan query string', () => {
  assert.ok(isVideoUrl('https://x/a.MOV'));
  assert.ok(isVideoUrl('https://x/a.mp4?x=1'));
  assert.ok(!isVideoUrl('https://x/a.jpg'));
  assert.ok(!isVideoUrl(null));
});

test('toPublicWork mengisi nilai bawaan yang masuk akal', () => {
  const w = toPublicWork(
    { id: '1', title: null, author: null, author_id: null, division: null, type: null, image_url: null, thumbnail_url: null, created_at: '2026-11-28' },
    'rina',
  );
  assert.equal(w.title, 'Tanpa judul');
  assert.equal(w.author, 'rina');
  assert.equal(w.division, 'graphics');
  assert.equal(w.image, null);
  assert.equal(w.video, null);
  assert.equal(w.full, null);
  assert.equal(w.edisi, 'grafis');
});

test('ratioFor stabil per id dan hashString deterministik', () => {
  assert.equal(ratioFor('abc'), ratioFor('abc'));
  assert.equal(hashString('abc'), hashString('abc'));
  assert.equal(formatNo(7), '007');
});

test('toPublicWork membedakan karya kurasi dan karya anggota', () => {
  const base = { id: '9', title: 'x', author: 'a', author_id: null, division: 'graphics', type: 'image', image_url: null, thumbnail_url: null, created_at: '2026-12-01' };
  assert.equal(toPublicWork({ ...base, tags: ['katalog-ig'] }, null).asal, 'kurasi');
  assert.equal(toPublicWork({ ...base, tags: ['poster'] }, null).asal, 'anggota');
  assert.equal(toPublicWork(base, null).asal, 'anggota');
});

test('toPublicWork menormalkan status; tanpa kolom status dianggap terbit', () => {
  const base = { id: '9', title: 'x', author: 'a', author_id: null, division: 'graphics', type: 'image', image_url: null, thumbnail_url: null, created_at: '2026-12-01' };
  assert.equal(toPublicWork(base, null).status, 'published');
  assert.equal(toPublicWork({ ...base, status: 'pending' }, null).status, 'pending');
  assert.equal(toPublicWork({ ...base, status: 'rejected' }, null).status, 'rejected');
  assert.equal(toPublicWork({ ...base, status: 'aneh' }, null).status, 'published');
});

test('edisiOf memetakan divisi baru Fotografi dan Ilustrasi', () => {
  assert.equal(edisiOf('photography'), 'foto');
  assert.equal(edisiOf('illustration'), 'ilus');
  assert.equal(edisiOf('coding'), 'kode');
  assert.equal(edisiOf('tidak-dikenal'), 'grafis');
});

test('isMissingColumn mengenali database yang belum dimigrasi', () => {
  assert.ok(isMissingColumn({ code: '42703', message: 'column works.status does not exist' }));
  assert.ok(isMissingColumn({ message: 'column "status" does not exist' }));
  assert.ok(!isMissingColumn({ code: '42501', message: 'permission denied' }));
  assert.ok(!isMissingColumn(null));
});

test('youtubeId mengenali semua bentuk tautan YouTube dan menolak yang lain', () => {
  assert.equal(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://www.youtube.com/watch?feature=share&v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://youtu.be/dQw4w9WgXcQ?t=3'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://www.youtube.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://evil.example/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(youtubeId(null), null);
});

test('slideImages memakai semua slide, jatuh ke gambar utama, dan membuang berkas video', () => {
  assert.deepEqual(slideImages({ slides: [{ content: 'https://x/1.jpg' }, { content: 'https://x/2.jpg' }], image_url: 'https://x/c.jpg' }), ['https://x/1.jpg', 'https://x/2.jpg']);
  assert.deepEqual(slideImages({ slides: [], image_url: 'https://x/c.jpg' }), ['https://x/c.jpg']);
  assert.deepEqual(slideImages({ slides: null, image_url: 'https://x/c.mp4' }), []);
  assert.deepEqual(slideImages({ slides: [{ content: 'javascript:alert(1)' }], image_url: null }), []);
});

test('validateUsername menerima handle yang aman dipakai di URL dan menolak sisanya', () => {
  assert.equal(validateUsername('rina_01'), null);
  assert.equal(validateUsername('a.b'), null);
  assert.match(validateUsername('ab') ?? '', /minimal 3/);
  assert.match(validateUsername('x'.repeat(25)) ?? '', /maksimal 24/);
  assert.match(validateUsername('Rina') ?? '', /huruf kecil/);
  assert.match(validateUsername('a/b') ?? '', /huruf kecil/);
  assert.match(validateUsername('a b c') ?? '', /huruf kecil/);
});

test('authErrorMessage menerjemahkan galat umum dan punya cadangan', () => {
  assert.equal(authErrorMessage({ message: 'Invalid login credentials' }, 'login'), 'Email atau password salah.');
  assert.match(authErrorMessage({ message: 'User already registered' }, 'register'), /sudah terdaftar/);
  assert.match(authErrorMessage({ message: 'Database error saving new user' }, 'register'), /sudah dipakai/);
  assert.match(authErrorMessage({ message: 'Failed to fetch' }, 'login'), /koneksi/);
  assert.match(authErrorMessage({ code: 'weak_password' }, 'register'), /lemah/);
  assert.match(authErrorMessage(null, 'login'), /Gagal masuk/);
  assert.match(authErrorMessage({ message: 'aneh' }, 'register'), /Gagal mendaftar/);
});

import { wrapTitle, typoCard, escapeXml } from '../lib/typoCard';

test('wrapTitle membungkus, memotong kata panjang, dan memberi elipsis', () => {
  assert.deepEqual(wrapTitle('Hujan di atas atap', 10, 3), ['Hujan di', 'atas atap']);
  assert.equal(wrapTitle('x'.repeat(40), 10, 2)[0].length, 10);
  const long = wrapTitle('satu dua tiga empat lima enam tujuh delapan sembilan sepuluh', 8, 2);
  assert.equal(long.length, 2);
  assert.ok(long[1].endsWith('…'));
  assert.deepEqual(wrapTitle('', 10, 3), []);
});

test('typoCard: SVG valid, judul di-escape, kode memakai latar gelap', () => {
  const svg = decodeURIComponent(typoCard('<script>alert(1)</script> & "x"', 'tulis').split(',')[1]);
  assert.ok(!svg.includes('<script>'));
  assert.ok(svg.includes('&lt;script&gt;') || svg.includes('&lt;'));
  assert.ok(svg.includes('#FFE98A'));
  assert.ok(decodeURIComponent(typoCard('Demo', 'kode').split(',')[1]).includes('fill="#0E0E0F"'));
  assert.equal(escapeXml(`&<>"'`), '&amp;&lt;&gt;&quot;&apos;');
});

test('toPublicWork: tulisan dan kode tanpa gambar mendapat kartu tipografi, gambar asli tetap diutamakan', () => {
  const base = { id: 'a', title: 'Puisi Hujan', author: 'x', author_id: null, division: 'writing', image_url: null, thumbnail_url: null, created_at: '2026-01-01' };
  assert.match(toPublicWork({ ...base, type: 'text' }, null).image ?? '', /^data:image\/svg\+xml/);
  assert.match(toPublicWork({ ...base, type: 'code' }, null).image ?? '', /^data:image\/svg\+xml/);
  assert.equal(toPublicWork({ ...base, type: 'image' }, null).image, null);
  assert.equal(toPublicWork({ ...base, type: 'text', thumbnail_url: 'https://x/y.webp' }, null).image, 'https://x/y.webp');
  assert.equal(toPublicWork({ ...base, type: 'text' }, null).full, null);
});
