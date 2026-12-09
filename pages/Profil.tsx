import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../components/AuthProvider';
import { supabase } from '../lib/supabase';
import { EDISI } from '../lib/edisi';
import { isMissingColumn, toPublicWork, type PublicWork, type WorkRow } from '../lib/works';
import { safeHttpUrl } from '../lib/safe-url';
import { mapKurasi } from '../hooks/useWorks';
import { WorkImage } from '../components/modern/WorkImage';
import { EditWorkDialog, type EditableWork } from '../components/modern/EditWorkDialog';
import { Arrow, EmptyState, LinkButton, LoadingMark, PAGE_X, SectionRule } from '../components/modern/ui';

interface ProfileRow {
  id: string;
  username: string | null;
  avatar_url: string | null;
  bio: string | null;
  website: string | null;
  role: string | null;
  created_at: string | null;
}

type OwnWork = PublicWork & { description: string | null };

const COLUMNS = 'id, title, description, author, author_id, division, type, image_url, thumbnail_url, link, tags, created_at';
const edisiName = (key: string) => EDISI.find((e) => e.key === key)?.nama ?? key;
const ROLE_LABEL: Record<string, string> = { admin: 'Pengurus', moderator: 'Moderator' };

const STATUS_BADGE: Record<string, string> = {
  pending: 'bg-[#FFE98A] text-[#0E0E0F]',
  rejected: 'bg-[#B3261E] text-[#EDEDEB]',
};
const STATUS_TEXT: Record<string, string> = { pending: 'Menunggu', rejected: 'Ditolak' };

// /profile/:username: portofolio anggota. Publik melihat karya terbit; pemilik juga melihat yang menunggu atau ditolak.
export const Profil: React.FC = () => {
  const { username } = useParams<{ username: string }>();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [edisi, setEdisi] = useState('all');
  const [editing, setEditing] = useState<EditableWork | null>(null);

  const profileQ = useQuery<ProfileRow | null>({
    queryKey: ['profil', username],
    enabled: !!username,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, avatar_url, bio, website, role, created_at')
        .eq('username', username as string)
        .maybeSingle();
      if (error) throw error;
      return (data as ProfileRow | null) ?? null;
    },
  });
  const profile = profileQ.data;
  const isOwner = !!user && !!profile && user.id === profile.id;

  const worksQ = useQuery<OwnWork[]>({
    queryKey: ['profil-works', profile?.id, isOwner],
    enabled: !!profile?.id,
    queryFn: async () => {
      const build = (cols: string, published: boolean) => {
        let q = supabase.from('works').select(cols).eq('author_id', profile!.id).order('created_at', { ascending: false }).limit(300);
        if (published) q = q.eq('status', 'published');
        return q;
      };
      // Pemilik membaca semua statusnya sendiri lewat RLS; pengunjung hanya yang terbit. Sebelum migrasi 20261209 kolom status belum ada.
      let { data, error } = await build(`${COLUMNS}, status`, !isOwner);
      if (error && isMissingColumn(error)) ({ data, error } = await build(COLUMNS, false));
      if (error) throw error;
      return ((data ?? []) as unknown as (WorkRow & { description?: string | null })[]).map((r) => ({
        ...toPublicWork(mapKurasi(r as WorkRow), profile!.username),
        description: r.description ?? null,
      }));
    },
  });

  const works = useMemo(() => worksQ.data ?? [], [worksQ.data]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    works.forEach((w) => { c[w.edisi] = (c[w.edisi] ?? 0) + 1; });
    return c;
  }, [works]);
  const shown = edisi === 'all' ? works : works.filter((w) => w.edisi === edisi);
  const published = works.filter((w) => w.status === 'published').length;
  const waiting = works.filter((w) => w.status !== 'published').length;
  const site = safeHttpUrl(profile?.website);

  if (profileQ.isLoading) return <LoadingMark label="Memuat profil" />;
  if (profileQ.isError) {
    return (
      <div className={`${PAGE_X} py-20`}>
        <EmptyState title="Profil belum bisa dimuat" hint="Periksa koneksi lalu coba lagi." action={<button type="button" onClick={() => profileQ.refetch()} className="border-b border-[#0E0E0F] pb-0.5 font-mono text-[11px]">Coba lagi</button>} />
      </div>
    );
  }
  if (!profile) {
    return (
      <div className={`${PAGE_X} py-20`}>
        <EmptyState title="Profil tidak ditemukan" hint={`Tidak ada anggota bernama @${username}.`} action={<LinkButton to="/karya">Lihat Katalog</LinkButton>} />
      </div>
    );
  }

  return (
    <>
      <header className={`${PAGE_X} pb-[clamp(24px,4vw,56px)] pt-[clamp(24px,5vw,64px)]`}>
        <div className="border-t-2 border-[#0E0E0F] pt-3 font-mono text-[11px]">
          (Profil){profile.role && ROLE_LABEL[profile.role] ? ` · ${ROLE_LABEL[profile.role]}` : ''}
        </div>
        <div className="mt-6 flex flex-col gap-6 md:flex-row md:items-end md:gap-10">
          {profile.avatar_url ? (
            <img src={profile.avatar_url} alt="" width={120} height={120} referrerPolicy="no-referrer" className="h-24 w-24 flex-none border border-[#0E0E0F] object-cover md:h-[120px] md:w-[120px]" />
          ) : (
            <div aria-hidden className="grid h-24 w-24 flex-none place-content-center border border-[#0E0E0F] bg-[#0E0E0F] font-display text-4xl font-bold text-[#EDEDEB] md:h-[120px] md:w-[120px]">
              {(profile.username ?? '?').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="break-words pb-1 font-display text-[clamp(2.4rem,7vw,6rem)] font-bold leading-[0.95] tracking-[-0.05em]">@{profile.username}</h1>
            {profile.bio && <p className="mt-4 max-w-[60ch] whitespace-pre-line text-[clamp(1rem,1.4vw,1.15rem)] leading-relaxed text-[#2B2B2E]">{profile.bio}</p>}
            <p className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11px] text-[#55555A]">
              <span>{published} karya terbit</span>
              {profile.created_at && <span>Bergabung {new Date(profile.created_at).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</span>}
              {site && <a href={site} target="_blank" rel="noopener noreferrer nofollow" className="border-b border-[#0E0E0F] pb-0.5 text-[#0E0E0F]">{site.replace(/^https?:\/\//, '').replace(/\/$/, '')} ↗</a>}
            </p>
            {isOwner && (
              <p className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
                <LinkButton to="/studio">Unggah karya</LinkButton>
                <LinkButton to="/settings">Pengaturan profil</LinkButton>
              </p>
            )}
          </div>
        </div>
      </header>

      {isOwner && waiting > 0 && (
        <div className={`${PAGE_X} pb-4`}>
          <div role="status" className="border border-[#0E0E0F] bg-[#FFE98A] px-4 py-3 font-mono text-[11px]">
            {waiting} karyamu belum tampil di Katalog (menunggu persetujuan atau ditolak). Hanya kamu dan pengurus yang melihatnya.
          </div>
        </div>
      )}

      <section className={`${PAGE_X} pb-[clamp(48px,8vw,120px)]`} aria-label="Karya">
        <SectionRule label="(Karya)" aside={`${shown.length} karya`} />

        {Object.keys(counts).length > 1 && (
          <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Filter edisi">
            <button type="button" aria-pressed={edisi === 'all'} onClick={() => setEdisi('all')} className={`border px-3 py-1.5 font-mono text-[11px] ${edisi === 'all' ? 'border-[#0E0E0F] bg-[#0E0E0F] text-[#EDEDEB]' : 'border-[#0E0E0F]/15 hover:border-[#0E0E0F]'}`}>
              Semua <em className="not-italic opacity-60">{works.length}</em>
            </button>
            {Object.keys(counts).map((k) => (
              <button key={k} type="button" aria-pressed={edisi === k} onClick={() => setEdisi(k)} className={`border px-3 py-1.5 font-mono text-[11px] ${edisi === k ? 'border-[#0E0E0F] bg-[#0E0E0F] text-[#EDEDEB]' : 'border-[#0E0E0F]/15 hover:border-[#0E0E0F]'}`}>
                {edisiName(k)} <em className="not-italic opacity-60">{counts[k]}</em>
              </button>
            ))}
          </div>
        )}

        {worksQ.isLoading ? (
          <LoadingMark label="Memuat karya" />
        ) : worksQ.isError ? (
          <div className="mt-6"><EmptyState title="Karya belum bisa dimuat" action={<button type="button" onClick={() => worksQ.refetch()} className="border-b border-[#0E0E0F] pb-0.5 font-mono text-[11px]">Coba lagi</button>} /></div>
        ) : shown.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title={isOwner ? 'Portofoliomu masih kosong' : 'Belum ada karya'}
              hint={isOwner ? 'Unggah karya pertamamu. Karya dari akun baru ditinjau pengurus dulu sebelum tampil di Katalog.' : `@${profile.username} belum menerbitkan karya.`}
              action={isOwner ? <LinkButton to="/studio">Unggah karya pertama <Arrow /></LinkButton> : undefined}
            />
          </div>
        ) : (
          <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {shown.map((w) => (
              <li key={w.id} className="min-w-0">
                <Link to={`/karya/${w.id}`} className="group block" aria-label={`Buka karya ${w.title}`}>
                  <div className="relative overflow-hidden">
                    <WorkImage work={w} ratio={0.8} className="w-full transition-transform duration-500 group-hover:scale-[1.03]" />
                    {w.status !== 'published' && (
                      <span className={`absolute left-2 top-2 px-2 py-1 font-mono text-[10px] ${STATUS_BADGE[w.status]}`}>{STATUS_TEXT[w.status]}</span>
                    )}
                  </div>
                  <div className="mt-2 truncate font-display text-[15px] font-semibold tracking-tight">{w.title}</div>
                  <div className="font-mono text-[11px] text-[#55555A]">{edisiName(w.edisi)}</div>
                </Link>
                {isOwner && (
                  <button type="button" onClick={() => setEditing({ id: w.id, title: w.title, description: w.description, division: w.division })} className="mt-1 border-b border-[#0E0E0F] pb-0.5 font-mono text-[11px]">
                    Edit
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing && (
        <EditWorkDialog
          work={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: ['profil-works'] });
            qc.invalidateQueries({ queryKey: ['public-works'] });
            qc.invalidateQueries({ queryKey: ['work'] });
          }}
        />
      )}
    </>
  );
};

export default Profil;
