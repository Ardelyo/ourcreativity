// Teks blok koding mengikuti jadwal mini challenge "dari 0 jadi 1 karya" (sumber: koding.ourcreativity.id).
// Setelah semua tanggal lewat, teksnya kembali umum supaya halaman ini tidak pernah basi.

export interface Kabar {
  isi: string;
  tombol: string;
}

const WIB = (s: string) => Date.parse(`${s}+07:00`);

export const KABAR_UMUM: Kabar = {
  isi: 'Situs edisi Koding tetap buka seperti biasa. Lihat kegiatan, challenge, dan karya terbaru dari anak-anak OC Koding di sana.',
  tombol: 'Buka koding.ourcreativity.id',
};

export function kabarKoding(sekarang: number): Kabar {
  if (sekarang <= WIB('2027-01-03T23:59:59'))
    return {
      isi: 'Mini challenge “dari 0 jadi 1 karya” berlangsung 29 Desember sampai 4 Januari. Gratis, sendirian, seminggu, dengan total hadiah Rp1.000.000 untuk 5 pemenang. Pendaftaran tutup 3 Januari, 23.59 WIB.',
      tombol: 'Ikut di koding.ourcreativity.id',
    };
  if (sekarang <= WIB('2027-01-04T23:59:59'))
    return {
      isi: 'Hari terakhir mini challenge “dari 0 jadi 1 karya”. Sudah daftar? Kumpulkan karyamu sebelum 23.59 WIB malam ini.',
      tombol: 'Kumpulkan di koding.ourcreativity.id',
    };
  if (sekarang <= WIB('2027-01-07T23:59:59'))
    return {
      isi: 'Karya mini challenge “dari 0 jadi 1 karya” sudah masuk semua. Voting favorit member berjalan sampai 7 Januari, 23.59 WIB.',
      tombol: 'Lihat di koding.ourcreativity.id',
    };
  return KABAR_UMUM;
}

/** Nama halaman yang dituju pengunjung, untuk pesan "halaman itu ikut dikunci". Null untuk beranda. */
export function halamanDituju(pathname: string): string | null {
  const p = pathname.replace(/\/+$/, '').toLowerCase();
  if (!p || p === '/index.html') return null;
  const nama: [string, string][] = [
    ['/karya', 'Karya'], ['/tim', 'Tim'], ['/info', 'Info'], ['/kotak-surat', 'Kotak Surat'], ['/story', 'Cerita'], ['/cerita', 'Cerita'],
    ['/announcement', 'Pengumuman'], ['/pengumuman', 'Pengumuman'], ['/division', 'Divisi'], ['/edisi', 'Edisi'], ['/studio', 'Studio'],
    ['/settings', 'Pengaturan'], ['/profile', 'Profil'], ['/login', 'Masuk'], ['/register', 'Daftar'], ['/admin', 'Admin'],
  ];
  const cocok = nama.find(([a]) => p === a || p.startsWith(`${a}/`));
  return cocok ? cocok[1] : '';
}
