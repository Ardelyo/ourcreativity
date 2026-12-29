import test from 'node:test';
import assert from 'node:assert/strict';
import { KABAR_UMUM, halamanDituju, kabarKoding } from '../maintenance/jadwal';
import { keKarya, sebar } from '../maintenance/karya';

const t = (s: string) => Date.parse(`${s}+07:00`);

test('kabar koding mengikuti jadwal challenge lalu kembali umum', () => {
  assert.match(kabarKoding(t('2026-12-29T08:00:00')).isi, /Pendaftaran tutup 3 Januari/);
  assert.match(kabarKoding(t('2027-01-03T23:59:59')).isi, /Pendaftaran tutup/);
  assert.match(kabarKoding(t('2027-01-04T00:00:00')).isi, /Hari terakhir/);
  assert.match(kabarKoding(t('2027-01-05T10:00:00')).isi, /Voting/);
  assert.equal(kabarKoding(t('2027-01-08T00:00:00')), KABAR_UMUM);
});

test('halamanDituju mengenali rute lama, beranda, dan rute asing', () => {
  assert.equal(halamanDituju('/'), null);
  assert.equal(halamanDituju('/index.html'), null);
  assert.equal(halamanDituju('/karya/'), 'Karya');
  assert.equal(halamanDituju('/profile/siapa-saja'), 'Profil');
  assert.equal(halamanDituju('/Admin/users'), 'Admin');
  assert.equal(halamanDituju('/karyawan'), '');
});

test('keKarya membuang baris tanpa gambar atau kreator dan menolak tautan asing', () => {
  const dasar = { id: '1', author: 'a', division: 'coding', link: 'https://www.instagram.com/p/x/', image_url: 'g.jpg', thumbnail_url: null };
  const hasil = keKarya([dasar, { ...dasar, id: '2', author: null }, { ...dasar, id: '3', image_url: null }, { ...dasar, id: '4', link: 'javascript:alert(1)' }]);
  assert.deepEqual(hasil.map((k) => k.id), ['1', '4']);
  assert.equal(hasil[0].edisi, 'Koding');
  assert.equal(hasil[1].tautan, null);
});

test('sebar mengambil anggota merata tanpa duplikat', () => {
  assert.deepEqual(sebar([1, 2], 5), [1, 2]);
  const s = sebar(Array.from({ length: 165 }, (_, i) => i), 84);
  assert.equal(new Set(s).size, 84);
  assert.ok(s[83] > 160);
});
