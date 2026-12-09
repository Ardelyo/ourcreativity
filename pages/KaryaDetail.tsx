import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../components/AuthProvider';
import { useWork, type WorkDetail } from '../hooks/useWork';
import { EDISI } from '../lib/edisi';
import { youtubeId } from '../lib/works';
import { generateCodePreview } from '../lib/codePreview';
import { sanitizeHtml } from '../lib/sanitize';
import { supabase } from '../lib/supabase';
import { CodeViewer } from '../components/Karya/CodeViewer';
import { ReportDialog } from '../components/modern/ReportDialog';
import { Arrow, EmptyState, LinkButton, LoadingMark, PAGE_X, SectionRule } from '../components/modern/ui';

const edisiOf = (key: string) => EDISI.find((e) => e.key === key);
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

/** Pembaca teks panjang: serif, lebar baris nyaman. HTML selalu disanitasi. */
const TextBody: React.FC<{ html: string | null }> = ({ html }) => (
  <article
    className="oc-prose mx-auto max-w-[68ch] font-editorial text-[clamp(1.1rem,1.6vw,1.35rem)] leading-[1.75] text-[#1A1A1C] [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-[#0E0E0F] [&_blockquote]:pl-4 [&_blockquote]:italic [&_h1]:mt-8 [&_h1]:font-display [&_h1]:text-3xl [&_h1]:font-bold [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:mt-6 [&_h3]:font-display [&_h3]:text-xl [&_h3]:font-bold [&_img]:my-6 [&_img]:max-w-full [&_ol]:ml-6 [&_ol]:list-decimal [&_p]:my-4 [&_ul]:ml-6 [&_ul]:list-disc"
    dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }}
  />
);

/** Karya kode: pratinjau hidup di iframe tersandbox (tanpa allow-same-origin), atau tampilan kode. */
const CodeBody: React.FC<{ w: WorkDetail }> = ({ w }) => {
  const [source, setSource] = useState(false);
  const srcDoc = useMemo(() => generateCodePreview(w.content, w.codeLanguage || 'html'), [w.content, w.codeLanguage]);
  return (
    <div className="mx-auto w-full max-w-[1100px]">
      <div className="mb-2 flex gap-4 font-mono text-[11px]" role="group" aria-label="Tampilan kode">
        <button type="button" aria-pressed={!source} onClick={() => setSource(false)} className={`border-b pb-0.5 ${!source ? 'border-[#0E0E0F]' : 'border-transparent text-[#8A8A8F]'}`}>[ Jalankan ]</button>
        <button type="button" aria-pressed={source} onClick={() => setSource(true)} className={`border-b pb-0.5 ${source ? 'border-[#0E0E0F]' : 'border-transparent text-[#8A8A8F]'}`}>[ Kode ]</button>
      </div>
      <div className="h-[min(70vh,680px)] overflow-hidden border border-[#0E0E0F] bg-[#0d1117]">
        {source ? (
          <CodeViewer content={w.content} />
        ) : (
          <iframe title={`Pratinjau ${w.title}`} sandbox="allow-scripts" srcDoc={srcDoc} className="h-full w-full border-0 bg-white" />
        )}
      </div>
      <p className="mt-2 font-mono text-[11px] text-[#55555A]">Kode berjalan di kotak terisolasi dan tidak bisa mengakses akunmu.</p>
    </div>
  );
};

/** Karya bergambar: satu gambar, atau carousel geser bila ada beberapa slide. */
const ImagesBody: React.FC<{ w: WorkDetail }> = ({ w }) => {
  const [i, setI] = useState(0);
  const imgs = w.images.length ? w.images : w.full ? [w.full] : [];
  if (!imgs.length) return <EmptyState title="Gambar tidak tersedia" hint="Berkas karya ini belum bisa ditampilkan." />;
  const step = (d: number) => setI((cur) => (cur + d + imgs.length) % imgs.length);
  return (
    <div
      className="relative mx-auto flex max-w-[1100px] flex-col items-center gap-3"
      onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); }}
    >
      <img key={imgs[i]} src={imgs[i]} alt={`${w.title} oleh ${w.author}${imgs.length > 1 ? `, gambar ${i + 1} dari ${imgs.length}` : ''}`} className="max-h-[78svh] max-w-full object-contain shadow-[0_24px_50px_-24px_rgba(0,0,0,0.5)]" />
      {imgs.length > 1 && (
        <div className="flex items-center gap-5 font-mono text-[11px]">
          <button type="button" onClick={() => step(-1)} className="border-b border-[#0E0E0F] pb-0.5">← Sebelumnya</button>
          <span aria-live="polite">{i + 1} / {imgs.length}</span>
          <button type="button" onClick={() => step(1)} className="border-b border-[#0E0E0F] pb-0.5">Berikutnya →</button>
        </div>
      )}
    </div>
  );
};

const VideoBody: React.FC<{ w: WorkDetail }> = ({ w }) => {
  const yt = youtubeId(w.content) ?? youtubeId(w.embedUrl) ?? youtubeId(w.video) ?? youtubeId(w.full);
  if (yt) {
    return (
      <div className="mx-auto aspect-video w-full max-w-[1100px] border border-[#0E0E0F] bg-black">
        <iframe title={w.title} src={`https://www.youtube-nocookie.com/embed/${yt}`} className="h-full w-full border-0" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      </div>
    );
  }
  if (w.video) {
    return <video src={w.video} poster={w.image ?? undefined} controls playsInline className="mx-auto max-h-[78svh] max-w-full bg-black" />;
  }
  return <EmptyState title="Video tidak tersedia" hint="Berkas video karya ini belum bisa diputar." />;
};

const Body: React.FC<{ w: WorkDetail }> = ({ w }) => {
  switch (w.type) {
    case 'text': return <TextBody html={w.content} />;
    case 'code': return <CodeBody w={w} />;
    case 'video': return <VideoBody w={w} />;
    default: return <ImagesBody w={w} />;
  }
};

const STATUS_COPY: Record<string, { judul: string; isi: string }> = {
  pending: { judul: 'Menunggu persetujuan', isi: 'Hanya kamu dan pengurus yang bisa melihat karya ini. Akan tampil di Katalog setelah disetujui.' },
  rejected: { judul: 'Belum bisa ditayangkan', isi: 'Karya ini tidak tampil di Katalog. Perbaiki lalu simpan ulang agar ditinjau lagi.' },
};

// /karya/:id: halaman karya yang bisa dibagikan. Tulisan terbaca penuh, kode bisa dijalankan, video diputar.
export default function KaryaDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user, profile } = useAuth();
  const { data: w, isLoading, isError, refetch } = useWork(id);
  const [reporting, setReporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (w) document.title = `${w.title} · ${w.author} · OurCreativity`;
    return () => { document.title = 'OurCreativity'; };
  }, [w]);

  if (isLoading) return <LoadingMark label="Memuat karya" />;
  if (isError) {
    return (
      <div className={`${PAGE_X} py-20`}>
        <EmptyState title="Karya belum bisa dimuat" hint="Periksa koneksi lalu coba lagi." action={<button type="button" onClick={() => refetch()} className="border-b border-[#0E0E0F] pb-0.5 font-mono text-[11px]">Coba lagi</button>} />
      </div>
    );
  }
  if (!w) {
    return (
      <div className={`${PAGE_X} py-20`}>
        <EmptyState title="Karya tidak ditemukan" hint="Tautannya salah, karya sudah dihapus, atau belum ditayangkan." action={<LinkButton to="/karya">Kembali ke Katalog</LinkButton>} />
      </div>
    );
  }

  const edisi = edisiOf(w.edisi);
  const isOwner = !!user && w.authorId === user.id;
  const handle = w.username ?? w.author;
  const status = STATUS_COPY[w.status];

  const share = async () => {
    const url = `${window.location.origin}/karya/${w.id}`;
    try {
      if (navigator.share) await navigator.share({ title: w.title, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    } catch { /* dibatalkan pengguna */ }
  };

  const remove = async () => {
    setDeleting(true);
    setDeleteError(false);
    const { error } = await supabase.from('works').delete().eq('id', w.id);
    if (error) { setDeleting(false); setDeleteError(true); return; }
    await qc.invalidateQueries({ queryKey: ['public-works'] });
    navigate(profile?.username ? `/profile/${profile.username}` : '/karya', { replace: true });
  };

  return (
    <>
      <div className={`${PAGE_X} pt-[clamp(16px,3vw,32px)]`}>
        <Link to="/karya" className="font-mono text-[11px] border-b border-transparent pb-0.5 hover:border-[#0E0E0F]">← Katalog</Link>
      </div>

      {status && isOwner && (
        <div className={`${PAGE_X} mt-4`}>
          <div role="status" className="border border-[#0E0E0F] bg-[#FFE98A] px-4 py-3 font-mono text-[11px]">
            <b>{status.judul}.</b> {status.isi}
            {w.status === 'rejected' && w.moderationNote && <span className="mt-1 block">Catatan pengurus: {w.moderationNote}</span>}
          </div>
        </div>
      )}

      <header className={`${PAGE_X} pb-[clamp(20px,4vw,48px)] pt-[clamp(16px,3vw,40px)]`}>
        <div className="border-t-2 border-[#0E0E0F] pt-3 font-mono text-[11px]">
          ({edisi?.nama ?? 'Karya'}) · {fmtDate(w.createdAt)}
        </div>
        <h1 className="mt-4 max-w-[22ch] text-balance break-words font-display text-[clamp(2.2rem,6vw,5.5rem)] font-bold leading-[0.92] tracking-[-0.05em]">{w.title}</h1>
        <p className="mt-4 font-mono text-[12px]">
          oleh{' '}
          {w.asal === 'kurasi' ? (
            <a href={`https://www.instagram.com/${handle}/`} target="_blank" rel="noopener noreferrer" className="underline">@{handle}</a>
          ) : w.username ? (
            <Link to={`/profile/${w.username}`} className="underline">@{w.username}</Link>
          ) : (
            <span>{w.author}</span>
          )}
        </p>
        {w.description && <p className="mt-5 max-w-[62ch] text-[clamp(1rem,1.4vw,1.2rem)] leading-relaxed text-[#2B2B2E]">{w.description}</p>}
      </header>

      <section className={`${PAGE_X} pb-[clamp(28px,5vw,64px)]`} aria-label="Isi karya">
        <Body w={w} />
      </section>

      <section className={`${PAGE_X} pb-[clamp(48px,8vw,100px)]`}>
        <SectionRule label="(Tentang karya ini)" />
        <div className="mt-4 grid gap-6 font-mono text-[11px] md:grid-cols-[1fr_auto] md:items-start">
          <dl className="grid max-w-[60ch] grid-cols-[auto_1fr] gap-x-6 gap-y-2">
            <dt className="text-[#8A8A8F]">Edisi</dt>
            <dd>{edisi ? <Link to={`/edisi/${edisi.key}`} className="underline">{edisi.nama}</Link> : w.edisi}</dd>
            <dt className="text-[#8A8A8F]">Jenis</dt>
            <dd>{w.type}</dd>
            {w.tags.length > 0 && (<><dt className="text-[#8A8A8F]">Tag</dt><dd>{w.tags.map((t) => `#${t}`).join(' ')}</dd></>)}
            {w.source && (<><dt className="text-[#8A8A8F]">Sumber</dt><dd><a href={w.source} target="_blank" rel="noopener noreferrer" className="underline">Post di Instagram ↗</a></dd></>)}
            {w.asal === 'kurasi' && (<><dt className="text-[#8A8A8F]">Kurasi</dt><dd>Dipilih pengurus. Hak cipta tetap milik kreatornya.</dd></>)}
          </dl>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <button type="button" onClick={share} className="oc-link inline-flex items-center gap-1.5 border-b border-[#0E0E0F] pb-0.5 font-display text-[15px] font-semibold tracking-tight">
              {copied ? 'Tautan disalin' : 'Bagikan'} <Arrow />
            </button>
            {isOwner ? (
              <button type="button" onClick={() => setConfirmDelete(true)} className="border-b border-[#B3261E] pb-0.5 text-[#B3261E]">Hapus karya</button>
            ) : user ? (
              <button type="button" onClick={() => setReporting(true)} className="border-b border-[#0E0E0F] pb-0.5">Laporkan</button>
            ) : (
              <Link to="/login" className="border-b border-[#0E0E0F] pb-0.5">Masuk untuk melaporkan</Link>
            )}
          </div>
        </div>
      </section>

      {reporting && <ReportDialog workId={w.id} onClose={() => setReporting(false)} />}

      {confirmDelete && (
        <div role="alertdialog" aria-modal="true" aria-label="Hapus karya" className="fixed inset-0 z-[95] grid place-items-center bg-[#0E0E0F]/40 p-4" onClick={(e) => e.target === e.currentTarget && !deleting && setConfirmDelete(false)}>
          <div className="w-full max-w-sm border border-[#0E0E0F] bg-[#EDEDEB] p-5 font-mono text-[11px]">
            <b className="font-display text-lg tracking-tight">Hapus karya ini?</b>
            <p className="mt-3 text-[12px] leading-relaxed">“{w.title}” akan dihapus dari Katalog dan profilmu. Tindakan ini tidak bisa dibatalkan.</p>
            {deleteError && <p role="alert" className="mt-2 text-[#B3261E]">Gagal menghapus. Coba lagi.</p>}
            <div className="mt-4 flex gap-4">
              <button type="button" onClick={remove} disabled={deleting} className="border border-[#B3261E] bg-[#B3261E] px-3 py-2 text-[#EDEDEB] disabled:opacity-60">{deleting ? 'Menghapus…' : 'Ya, hapus'}</button>
              <button type="button" onClick={() => setConfirmDelete(false)} disabled={deleting} className="border-b border-[#0E0E0F] pb-0.5">Batal</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
