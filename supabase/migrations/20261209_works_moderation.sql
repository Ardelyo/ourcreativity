-- Moderasi karya, hapus karya sendiri, laporan karya, dan pembatasan tipe berkas bucket `works`.
-- BELUM diterapkan di produksi. Idempotent. Uji dulu: `node tests/db/rls.mjs` (PGlite, tanpa jaringan).
--
-- Temuan audit yang ditutup (lihat docs/RENCANA_PLATFORM.md):
--  A1. Karya dari akun mana pun langsung tampil di katalog publik (SELECT USING true, tanpa status).
--  A2. Bucket `works` menerima tipe berkas apa pun (allowed_mime_types NULL), termasuk HTML/SVG.
--  A10. Anggota tidak bisa menghapus karyanya sendiri (hanya admin yang punya DELETE).
--
-- Aturan baru:
--  * works.status: 'pending' | 'published' | 'rejected'. Semua karya yang sudah ada menjadi 'published'.
--  * Karya baru dari anggota yang sudah disetujui (profiles.is_approved) langsung 'published';
--    dari akun yang belum disetujui menjadi 'pending' sampai admin/moderator menyetujui.
--  * Anggota tidak bisa mengubah status atau kolom moderasi karyanya sendiri. Mengedit karya
--    yang ditolak mengirimnya kembali ke antrean ('pending').
--  * Publik hanya melihat karya 'published'. Pemilik melihat karyanya sendiri apa pun statusnya.
--    Admin dan moderator melihat semuanya.
--  * Moderator (profiles.role = 'moderator') boleh memoderasi dan membaca laporan, tidak lebih.
--  * Penyisipan tanpa JWT (service role, SQL editor, tools/import_works.mjs) memakai status yang dikirim;
--    bawaannya 'pending', jadi skrip impor harus mengirim status 'published' secara eksplisit.
--
-- Urutan rilis: terapkan migrasi ini SEBELUM men-deploy frontend yang membaca works.status.
-- (Frontend tetap jalan bila kolom belum ada: useWorks jatuh kembali ke kueri tanpa filter status.)
--
-- Rollback:
--   DROP POLICY IF EXISTS works_select_visible ON public.works;
--   CREATE POLICY "works_select_public" ON public.works FOR SELECT USING (true);
--   DROP POLICY IF EXISTS works_delete_owner ON public.works;
--   DROP POLICY IF EXISTS works_moderate ON public.works;
--   DROP TRIGGER IF EXISTS trg_enforce_work_status ON public.works;
--   DROP FUNCTION IF EXISTS public.enforce_work_status();
--   DROP TABLE IF EXISTS public.work_reports;
--   ALTER TABLE public.works DROP COLUMN IF EXISTS status, DROP COLUMN IF EXISTS moderated_by,
--     DROP COLUMN IF EXISTS moderated_at, DROP COLUMN IF EXISTS moderation_note;
--   UPDATE storage.buckets SET allowed_mime_types = NULL WHERE id = 'works';

-- ---------------------------------------------------------------- kolom status
ALTER TABLE public.works ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'published';
ALTER TABLE public.works ALTER COLUMN status SET DEFAULT 'pending';
ALTER TABLE public.works ADD COLUMN IF NOT EXISTS moderated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.works ADD COLUMN IF NOT EXISTS moderated_at timestamptz;
ALTER TABLE public.works ADD COLUMN IF NOT EXISTS moderation_note text;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'works_status_check') THEN
    ALTER TABLE public.works ADD CONSTRAINT works_status_check CHECK (status IN ('pending', 'published', 'rejected'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'works_moderation_note_len') THEN
    ALTER TABLE public.works ADD CONSTRAINT works_moderation_note_len CHECK (moderation_note IS NULL OR char_length(moderation_note) <= 500);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_works_status_created_at ON public.works USING btree (status, created_at DESC);

-- ---------------------------------------------------------------- penegak status
CREATE OR REPLACE FUNCTION public.enforce_work_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  approved boolean;
BEGIN
  -- Tanpa JWT (service role / SQL editor) atau admin/moderator: pakai nilai yang dikirim.
  IF auth.uid() IS NULL OR COALESCE(public.get_auth_role(), '') IN ('admin', 'moderator') THEN
    IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status AND auth.uid() IS NOT NULL THEN
      NEW.moderated_by := auth.uid();
      NEW.moderated_at := now();
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT is_approved INTO approved FROM public.profiles WHERE id = auth.uid();
    NEW.status := CASE WHEN COALESCE(approved, false) THEN 'published' ELSE 'pending' END;
    NEW.moderated_by := NULL;
    NEW.moderated_at := NULL;
    NEW.moderation_note := NULL;
    RETURN NEW;
  END IF;

  -- UPDATE oleh pemilik: kolom moderasi tidak bisa disentuh.
  NEW.moderated_by := OLD.moderated_by;
  NEW.moderated_at := OLD.moderated_at;
  NEW.moderation_note := OLD.moderation_note;
  NEW.status := CASE WHEN OLD.status = 'rejected' THEN 'pending' ELSE OLD.status END;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_work_status() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_enforce_work_status ON public.works;
CREATE TRIGGER trg_enforce_work_status BEFORE INSERT OR UPDATE ON public.works
  FOR EACH ROW EXECUTE FUNCTION public.enforce_work_status();

-- ---------------------------------------------------------------- policy works
DROP POLICY IF EXISTS "works_select_public" ON public.works;
DROP POLICY IF EXISTS works_select_visible ON public.works;
CREATE POLICY works_select_visible ON public.works FOR SELECT
  USING (
    status = 'published'
    OR (SELECT auth.uid()) = author_id
    OR COALESCE((SELECT public.get_auth_role()), '') IN ('admin', 'moderator')
  );

DROP POLICY IF EXISTS works_delete_owner ON public.works;
CREATE POLICY works_delete_owner ON public.works FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = author_id);

DROP POLICY IF EXISTS works_moderate ON public.works;
CREATE POLICY works_moderate ON public.works FOR UPDATE TO authenticated
  USING (public.get_auth_role() = 'moderator')
  WITH CHECK (public.get_auth_role() = 'moderator');

-- ---------------------------------------------------------------- laporan karya
CREATE TABLE IF NOT EXISTS public.work_reports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id     uuid NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  reason      text NOT NULL,
  detail      text,
  status      text NOT NULL DEFAULT 'open',
  created_at  timestamptz NOT NULL DEFAULT now(),
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  CONSTRAINT work_reports_reason_check CHECK (reason IN ('plagiat', 'tidak_pantas', 'spam', 'hak_cipta', 'lainnya')),
  CONSTRAINT work_reports_detail_len CHECK (detail IS NULL OR char_length(detail) <= 500),
  CONSTRAINT work_reports_status_check CHECK (status IN ('open', 'resolved', 'dismissed')),
  CONSTRAINT work_reports_once UNIQUE (work_id, reporter_id)
);

CREATE INDEX IF NOT EXISTS idx_work_reports_status ON public.work_reports USING btree (status, created_at DESC);
ALTER TABLE public.work_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS work_reports_insert_own ON public.work_reports;
CREATE POLICY work_reports_insert_own ON public.work_reports FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = reporter_id AND status = 'open' AND resolved_by IS NULL);

DROP POLICY IF EXISTS work_reports_staff ON public.work_reports;
CREATE POLICY work_reports_staff ON public.work_reports FOR ALL TO authenticated
  USING (COALESCE(public.get_auth_role(), '') IN ('admin', 'moderator'))
  WITH CHECK (COALESCE(public.get_auth_role(), '') IN ('admin', 'moderator'));

-- ---------------------------------------------------------------- storage
-- Hanya tipe yang benar-benar diunggah aplikasi: gambar (Studio mengompres ke WebP), video MP4/WebM/MOV.
-- SVG sengaja tidak diizinkan (bisa memuat skrip).
UPDATE storage.buckets
  SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
                                 'video/mp4', 'video/webm', 'video/quicktime']
  WHERE id = 'works';
