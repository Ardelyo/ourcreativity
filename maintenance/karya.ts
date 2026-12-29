// Karya member untuk isi brankas. Dibaca langsung dari katalog kurasi (tag `katalog-ig`) di Supabase lewat REST,
// tanpa supabase-js supaya halaman ini tetap ringan. Kalau gagal, brankas diisi kartu warna edisi.
import { EDISI } from './tanda';

export interface Karya {
  id: string;
  kreator: string;
  edisi: string;
  warna: string;
  tautan: string | null;
  gambar: string;
}

interface Baris {
  id: string;
  author: string | null;
  division: string | null;
  link: string | null;
  image_url: string | null;
  thumbnail_url: string | null;
}

const DIVISI_KE_EDISI: Record<string, string> = {
  graphics: 'grafis', video: 'video', writing: 'tulis', coding: 'kode', meme: 'meme', photography: 'foto', illustration: 'ilus',
};

const tautanAman = (s: string | null): string | null => (s && /^https:\/\/(www\.)?instagram\.com\//.test(s) ? s : null);

export function keKarya(rows: Baris[]): Karya[] {
  return rows.flatMap((r) => {
    const gambar = r.thumbnail_url || r.image_url;
    if (!gambar || !r.author) return [];
    const e = EDISI.find((x) => x.key === (DIVISI_KE_EDISI[r.division ?? ''] ?? 'grafis')) ?? EDISI[2];
    return [{ id: r.id, kreator: r.author, edisi: e.nama, warna: e.warna, tautan: tautanAman(r.link), gambar }];
  });
}

/** Ambil `n` anggota yang tersebar merata dari daftar, supaya semua masa dan edisi ikut terwakili. */
export function sebar<T>(xs: T[], n: number): T[] {
  if (xs.length <= n) return xs.slice();
  return Array.from({ length: n }, (_, i) => xs[Math.floor((i * xs.length) / n)]);
}

export async function ambilKarya(): Promise<Karya[]> {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !key) return [];
  try {
    const q = 'select=id,author,division,link,image_url,thumbnail_url&tags=cs.%7Bkatalog-ig%7D&order=created_at.desc,id&limit=400';
    const res = await fetch(`${url}/rest/v1/works?${q}`, { headers: { apikey: key }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    return keKarya((await res.json()) as Baris[]);
  } catch {
    return [];
  }
}
