// Tanda OC dan ikon tujuh edisi sebagai vektor. Digambar ulang secara geometris dari
// public/brand/*.png di branch feat/platform-katalog (berkas aslinya hanya 162x90 px).

/** Kotak pandang tanda OC. */
export const TANDA_BOX = { x: 23, y: 24, w: 467, h: 254 };

/** Badan utama: lingkaran O, pita silang, dan lengan atas C. Lubang mata digabung lewat evenodd. */
export const TANDA_BADAN =
  'M275 96.4L310.2 61.2A127 127 0 0 1 489.8 61.2L436.8 114.2A52 52 0 0 0 363.2 114.2L239.8 240.8A127 127 0 1 1 239.8 61.2Z';
export const TANDA_MATA = 'M192.9 118.2L218 151L192.9 183.8A54 54 0 1 1 192.9 118.2Z';
export const TANDA_IRIS = 'M186 151A36 36 0 1 1 114 151A36 36 0 1 1 186 151Z';
export const TANDA_PUPIL = 'M160 151A10 10 0 1 1 140 151A10 10 0 1 1 160 151Z';
/** Lengan bawah C, terpisah dari badan. */
export const TANDA_LENGAN = 'M349 174L298.5 224.5A127 127 0 0 0 489.8 240.8L436.8 187.8A52 52 0 0 1 349 174Z';

export const tandaSvg = (): string =>
  `<svg viewBox="${TANDA_BOX.x} ${TANDA_BOX.y} ${TANDA_BOX.w} ${TANDA_BOX.h}" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="${TANDA_BADAN}${TANDA_MATA}${TANDA_IRIS}${TANDA_PUPIL}"/><path d="${TANDA_LENGAN}"/></svg>`;

export interface Edisi {
  key: string;
  nama: string;
  handle: string;
  warna: string;
  /** Isi SVG pada kotak 100x100, memakai currentColor. */
  ikon: string;
}

// Urutan, nama, akun, dan warna mengikuti lib/edisi.ts di branch katalog.
export const EDISI: Edisi[] = [
  {
    key: 'video', nama: 'Video Editing', handle: 'ocevideoediting', warna: '#9B1218',
    ikon: '<path d="M20 25h46q7 0 5 7l-9 37q-2 6-8 6H11q-7 0-5-7l8-37q1-6 6-6Z"/><path d="M75 45 95 30q3-2 2 2l-9 38q-1 4-3 1L71 58Z"/>',
  },
  {
    key: 'foto', nama: 'Fotografi', handle: 'oc.fotografi', warna: '#16802C',
    ikon: '<path fill-rule="evenodd" d="M20 28h11l4-6q2-3 5-3h34q4 0 5 3l2 6h9q7 0 6 7l-8 40q-1 6-8 6H12q-7 0-6-7l7-40q1-6 7-6ZM52 35a19 19 0 1 0 .1 0ZM52 41a13 13 0 1 1-.1 0Z"/>',
  },
  {
    key: 'grafis', nama: 'Desain Grafis', handle: 'ocdesaingrafis', warna: '#6D2AF2',
    ikon: '<path fill-rule="evenodd" d="m73 5 22 18-15 11-9 25-36 10 23-23a7 7 0 1 0-4-4L31 65l10-35 24-9Z"/><path d="M18 50 46 79M13 38a7.500 7.500 0 1 0 .1 0Z" fill="none" stroke="currentColor" stroke-width="5"/><path d="M50 79a7.500 7.500 0 1 0 .1 0Z" fill="none" stroke="currentColor" stroke-width="5"/>',
  },
  {
    key: 'ilus', nama: 'Ilustrasi', handle: 'ocillustrasi', warna: '#14B8E8',
    ikon: '<path d="M90 8q5 3 1 9L58 60 45 49 82 10q4-4 8-2Z"/><path d="M41 53 54 65q1 17-13 24-15 7-34 2 10-4 12-15 3-22 22-23Z"/>',
  },
  {
    key: 'tulis', nama: 'Karya Tulis', handle: 'ourcreativity.ofc', warna: '#8A8A8F',
    ikon: '<path fill-rule="evenodd" d="M16 8h53L58 19H25v5h28l-7 8H25v5h16l-7 8H25v5h5q-7 9-6 20 1 9 11 9 11-1 18-8l28-28v41q0 6-6 6H16q-6 0-6-6V14q0-6 6-6Z"/><path d="M78 13q5-3 10 2t3 10L49 68q-6 5-13 5-6 0-6-6 0-8 6-13Z"/>',
  },
  {
    key: 'meme', nama: 'Meme', handle: 'ocedisimeme.id', warna: '#E0252B',
    ikon: '<path fill-rule="evenodd" d="M50 7a42 42 0 0 1 41 49q9 5 5 13-4 6-13 3a42 42 0 0 1-66 0q-9 3-13-3-4-8 5-13A42 42 0 0 1 50 7ZM22 42q9-9 19 0l-2 4q-8-6-15 0ZM59 42q9-9 19 0l-2 4q-8-6-15 0ZM23 55q27 5 54 0-3 26-27 26T23 55Z"/>',
  },
  {
    key: 'kode', nama: 'Koding', handle: 'oc.koding', warna: '#148562',
    ikon: '<path d="M28 27 9 51l22 20M72 27l21 24-18 20" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path d="M50 14h11L52 86H40Z"/>',
  },
];

export const ikonSvg = (e: Edisi, warna = 'currentColor'): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="128" height="128" fill="currentColor" color="${warna}" aria-hidden="true">${e.ikon}</svg>`;
