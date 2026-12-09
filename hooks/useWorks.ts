import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { isKurasi, isMissingColumn, toPublicWork, type PublicWork, type WorkRow } from '../lib/works';

const COLUMNS = 'id, title, author, author_id, division, type, image_url, thumbnail_url, link, tags, created_at';
/** Ukuran satu halaman kueri. Di bawah batas max-rows PostgREST bawaan Supabase (1000). */
export const PAGE_SIZE = 500;
/** Batas atas karya yang dimuat untuk katalog, supaya bola tetap ringan di HP. */
export const MAX_WORKS = 2000;

type Row = WorkRow & { link?: string | null; tags?: string[] | null };


/**
 * Ambil karya terbit, halaman demi halaman. Filter status ditulis eksplisit (bukan hanya mengandalkan RLS),
 * sebab pemilik dan admin juga bisa membaca karya pending lewat RLS dan itu tidak boleh muncul di katalog publik.
 * Bila kolom status belum ada di database, kueri diulang tanpa filter (perilaku sebelum moderasi).
 */
async function fetchPublishedRows(): Promise<Row[]> {
  const rows: Row[] = [];
  let withStatus = true;
  for (let from = 0; from < MAX_WORKS; from += PAGE_SIZE) {
    const to = Math.min(from + PAGE_SIZE, MAX_WORKS) - 1;
    let q = supabase.from('works').select(COLUMNS).order('created_at', { ascending: false }).range(from, to);
    if (withStatus) q = q.eq('status', 'published');
    let { data, error } = await q;
    if (error && withStatus && isMissingColumn(error)) {
      withStatus = false;
      ({ data, error } = await supabase.from('works').select(COLUMNS).order('created_at', { ascending: false }).range(from, to));
    }
    if (error) throw error;
    const page = (data ?? []) as Row[];
    rows.push(...page);
    if (page.length < to - from + 1) break;
  }
  return rows;
}

/** Peta author_id -> username untuk karya anggota. */
export async function fetchUsernames(authorIds: string[]): Promise<Map<string, string>> {
  const usernames = new Map<string, string>();
  const ids = [...new Set(authorIds.filter(Boolean))];
  for (let i = 0; i < ids.length; i += 200) {
    const { data: profiles } = await supabase.from('profiles').select('id, username').in('id', ids.slice(i, i + 200));
    (profiles ?? []).forEach((p: { id: string; username: string | null }) => {
      if (p.username) usernames.set(p.id, p.username);
    });
  }
  return usernames;
}

/** Karya hasil impor katalog Instagram: author berisi username, link berisi tautan postingan asli. */
export const mapKurasi = (r: Row): WorkRow => (isKurasi(r) ? { ...r, username: r.author, source: r.link ?? undefined } : r);

/**
 * Karya terbit untuk tampilan publik (landing, galeri Karya, profil edisi).
 * Hanya membaca kolom yang dibutuhkan, tanpa hitungan like/komentar, supaya ringan.
 * `limit` memotong hasil di sisi klien; semua pemanggil berbagi satu cache.
 */
export function useWorks(limit = MAX_WORKS) {
  return useQuery<PublicWork[], Error, PublicWork[]>({
    queryKey: ['public-works'],
    queryFn: async () => {
      // Mode demo (pengembangan): baca manifest lokal supaya UI bisa dilihat tanpa Supabase.
      if (import.meta.env.VITE_DEMO_WORKS === '1') {
        const res = await fetch('/demo/works.json');
        if (!res.ok) throw new Error('Data demo tidak ditemukan di /demo/works.json');
        const demo = (await res.json()) as WorkRow[];
        return demo.filter((r) => !r.status || r.status === 'published').map((r) => toPublicWork(r, null));
      }
      const rows = (await fetchPublishedRows()).map(mapKurasi);
      const usernames = await fetchUsernames(rows.map((r) => r.author_id).filter((id): id is string => !!id));
      return rows.map((r) => toPublicWork(r, r.author_id ? usernames.get(r.author_id) ?? null : null));
    },
    select: (all) => (limit < all.length ? all.slice(0, limit) : all),
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });
}
