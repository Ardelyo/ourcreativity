-- Hanya admin yang boleh menulis karya bertag 'katalog-ig'.
--
-- Halaman publik menampilkan karya bertag ini tanpa persetujuan, jadi tag tersebut
-- tidak boleh bisa dipasang oleh akun biasa. Koneksi tanpa sesi pengguna (SQL editor,
-- service role, tools/import_works.mjs) tetap diizinkan.
--
-- Sudah diterapkan di produksi pada 31 Desember 2026 (versi 20261231114158). Idempotent.
--
-- Rollback:
--   DROP TRIGGER IF EXISTS trg_protect_works_katalog_tag ON public.works;
--   DROP FUNCTION IF EXISTS public.protect_works_katalog_tag();

create or replace function public.protect_works_katalog_tag()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if coalesce(new.tags, '{}') @> array['katalog-ig']::text[]
     and auth.uid() is not null
     and coalesce(public.get_auth_role(), '') <> 'admin' then
    raise exception 'Tag katalog-ig hanya untuk admin' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.protect_works_katalog_tag() from public, anon, authenticated;

drop trigger if exists trg_protect_works_katalog_tag on public.works;
create trigger trg_protect_works_katalog_tag
  before insert or update on public.works
  for each row execute function public.protect_works_katalog_tag();
