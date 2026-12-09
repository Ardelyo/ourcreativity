import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { slideImages, toPublicWork, type PublicWork, type WorkRow } from '../lib/works';
import { mapKurasi } from './useWorks';

const DETAIL_COLUMNS =
  'id, title, author, author_id, division, type, image_url, thumbnail_url, link, tags, created_at, description, content, code_language, embed_url, slides';

export interface WorkDetail extends PublicWork {
  description: string | null;
  /** HTML (tulisan), JSON berkas proyek (kode), atau teks lain sesuai tipe. */
  content: string | null;
  codeLanguage: string | null;
  embedUrl: string | null;
  authorId: string | null;
  /** Semua gambar karya bergambar (slide), atau satu gambar utama. */
  images: string[];
  tags: string[];
  moderationNote: string | null;
}

export const toWorkDetail = (row: WorkRow, username: string | null): WorkDetail => ({
  ...toPublicWork(row, username),
  description: row.description?.trim() || null,
  content: row.content ?? null,
  codeLanguage: row.code_language ?? null,
  embedUrl: row.embed_url ?? null,
  authorId: row.author_id,
  images: slideImages(row),
  tags: (row.tags ?? []).filter((t) => t !== 'katalog-ig'),
  moderationNote: row.moderation_note ?? null,
});

/**
 * Satu karya lengkap untuk halaman /karya/:id. Visibilitas diserahkan ke RLS:
 * publik hanya mendapat karya terbit, pemilik juga mendapat karyanya yang pending/ditolak.
 * Mengembalikan null bila karya tidak ada atau tidak boleh dilihat.
 */
export function useWork(id: string | undefined) {
  return useQuery<WorkDetail | null>({
    queryKey: ['work', id],
    enabled: !!id,
    queryFn: async () => {
      if (!id) return null;
      if (import.meta.env.VITE_DEMO_WORKS === '1') {
        const res = await fetch('/demo/works.json');
        const demo = res.ok ? ((await res.json()) as WorkRow[]) : [];
        const row = demo.find((r) => r.id === id);
        return row ? toWorkDetail(row, row.username ?? null) : null;
      }
      // status/moderation_note dibaca terpisah supaya halaman tetap jalan sebelum migrasi 20261209.
      const { data, error } = await supabase.from('works').select(DETAIL_COLUMNS).eq('id', id).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const row = mapKurasi(data as WorkRow & { link?: string | null; tags?: string[] | null });
      const { data: mod } = await supabase.from('works').select('status, moderation_note').eq('id', id).maybeSingle();
      if (mod) Object.assign(row, mod);
      let username: string | null = null;
      if (row.author_id) {
        const { data: p } = await supabase.from('profiles').select('username').eq('id', row.author_id).maybeSingle();
        username = (p as { username?: string | null } | null)?.username ?? null;
      }
      return toWorkDetail(row, username);
    },
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });
}
