import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../components/AuthProvider';
import { REPORT_REASONS } from '../../components/modern/ReportDialog';
import { Dialog, DialogHead } from '../../components/modern/Dialog';
import { Em, EmptyState, LoadingMark, Rise, Tag } from '../../components/modern/ui';
import { FormError, inputCls } from '../../components/modern/AuthShell';
import { AdminHeader, ConfirmDialog, MonoButton, MonoLink, Pager, TabBar, boxField, fmtDate, useNotice } from '../../components/admin/ui';
import { useQueueCounts } from '../../components/admin/useQueueCounts';

type Tab = 'pending' | 'reports' | 'all';
const ITEMS_PER_PAGE = 20;

interface AdminWork {
    id: string;
    title: string;
    image_url: string | null;
    thumbnail_url: string | null;
    author: string | null;
    type: string;
    division: string | null;
    created_at: string;
    status: 'pending' | 'published' | 'rejected';
    moderation_note: string | null;
    slides: { content?: string }[] | null;
}

interface ReportRow {
    id: string;
    reason: string;
    detail: string | null;
    created_at: string;
    work_id: string;
    works: { id: string; title: string; author: string | null; status: string } | null;
}

const reasonLabel = (k: string) => REPORT_REASONS.find((r) => r.key === k)?.label ?? k;
const STATUS_LABEL: Record<string, string> = { pending: 'Menunggu', published: 'Terbit', rejected: 'Ditolak' };
const STATUS_TONE: Record<string, 'yellow' | 'ink' | 'danger'> = { pending: 'yellow', published: 'ink', rejected: 'danger' };

type DialogState =
    | { kind: 'reject'; ids: string[]; title: string; fromReport?: string }
    | { kind: 'delete'; id: string; title: string }
    | null;

// Dialog tolak karya. Catatan disimpan di sini (bukan di induk) supaya mengetik tidak merender ulang Dialog dan merebut fokus.
const RejectDialog: React.FC<{ title: string; busy: boolean; onConfirm: (note: string) => void; onClose: () => void }> = ({ title, busy, onConfirm, onClose }) => {
    const [note, setNote] = useState('');
    return (
        <Dialog label="Tolak karya" onClose={onClose}>
            <DialogHead title="Tolak karya ini?" onClose={onClose} />
            <div className="grid gap-4 px-5 py-5">
                <p className="text-[12px] leading-relaxed">“{title}” tidak akan tampil di Katalog. Pembuat bisa memperbaiki lalu menyimpan ulang agar ditinjau lagi.</p>
                <label className="grid gap-1.5">
                    <span className="text-[#55555A]">Catatan untuk pembuat (opsional)</span>
                    <textarea data-autofocus value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} rows={3} className={`${boxField} resize-none`} />
                    <span className="text-right text-[10px] text-[#8A8A8F]">{note.length}/500</span>
                </label>
                <div className="flex flex-wrap gap-2">
                    <MonoButton variant="dangerSolid" disabled={busy} onClick={() => onConfirm(note)}>Tolak karya</MonoButton>
                    <MonoButton onClick={onClose}>Batal</MonoButton>
                </div>
            </div>
        </Dialog>
    );
};

export const Content = () => {
    const queryClient = useQueryClient();
    const { profile } = useAuth();
    const isAdmin = profile?.role === 'admin';
    const [tab, setTab] = useState<Tab>('pending');
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [page, setPage] = useState(1);
    const [dialog, setDialog] = useState<DialogState>(null);
    const [failed, setFailed] = useState<string | null>(null);
    const { notify, node: noticeNode } = useNotice();

    useEffect(() => {
        const timer = setTimeout(() => { setDebouncedSearch(searchQuery); setPage(1); }, 500);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    const refresh = () => {
        queryClient.invalidateQueries({ queryKey: ['admin-works'] });
        queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
        queryClient.invalidateQueries({ queryKey: ['admin-queue-counts'] });
        queryClient.invalidateQueries({ queryKey: ['public-works'] });
    };

    const counts = useQueueCounts();

    const worksQ = useQuery({
        queryKey: ['admin-works', tab, page, debouncedSearch],
        enabled: tab !== 'reports',
        queryFn: async () => {
            let query = supabase
                .from('works')
                .select('id, title, image_url, thumbnail_url, author, type, division, created_at, status, moderation_note, slides', { count: 'exact' })
                .order('created_at', { ascending: tab === 'pending' })
                .range((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE - 1);
            if (tab === 'pending') query = query.eq('status', 'pending');
            if (debouncedSearch) {
                const q = debouncedSearch.replace(/[%,()]/g, ' ');
                query = query.or(`title.ilike.%${q}%,author.ilike.%${q}%`);
            }
            const { data, error, count } = await query;
            if (error) throw error;
            return { works: (data ?? []) as AdminWork[], total: count ?? 0 };
        },
        placeholderData: keepPreviousData,
    });

    const reportsQ = useQuery({
        queryKey: ['admin-reports'],
        enabled: tab === 'reports',
        queryFn: async () => {
            const { data, error } = await supabase
                .from('work_reports')
                .select('id, reason, detail, created_at, work_id, works(id, title, author, status)')
                .eq('status', 'open')
                .order('created_at', { ascending: true })
                .limit(100);
            if (error) throw error;
            return (data ?? []) as unknown as ReportRow[];
        },
    });

    const moderate = useMutation({
        mutationFn: async (v: { ids: string[]; status: 'published' | 'rejected'; note?: string; reportId?: string }) => {
            const { error } = await supabase
                .from('works')
                .update({ status: v.status, moderation_note: v.note?.trim() || null })
                .in('id', v.ids);
            if (error) throw error;
            if (v.reportId) {
                await supabase.from('work_reports').update({ status: 'resolved', resolved_by: profile?.id ?? null, resolved_at: new Date().toISOString() }).eq('id', v.reportId);
            }
        },
        onSuccess: (_d, v) => {
            notify(v.status === 'published' ? 'Karya disetujui.' : 'Karya ditolak.');
            setFailed(null);
            refresh();
        },
        onError: () => { setFailed('Aksi gagal. Periksa koneksi atau izinmu, lalu coba lagi.'); },
    });

    const closeReport = useMutation({
        mutationFn: async (v: { id: string; status: 'resolved' | 'dismissed' }) => {
            const { error } = await supabase.from('work_reports').update({ status: v.status, resolved_by: profile?.id ?? null, resolved_at: new Date().toISOString() }).eq('id', v.id);
            if (error) throw error;
        },
        onSuccess: (_d, v) => { notify(v.status === 'dismissed' ? 'Laporan diabaikan.' : 'Laporan ditandai selesai.'); setFailed(null); refresh(); },
        onError: () => setFailed('Laporan gagal diperbarui.'),
    });

    const remove = useMutation({
        mutationFn: async (id: string) => {
            const { error } = await supabase.from('works').delete().eq('id', id);
            if (error) throw error;
        },
        onSuccess: () => { notify('Karya dihapus.'); setFailed(null); setDialog(null); refresh(); },
        onError: () => { setFailed('Gagal menghapus karya.'); },
    });

    const closeDialog = useCallback(() => setDialog(null), []);

    const works = worksQ.data?.works ?? [];
    const totalPages = Math.ceil((worksQ.data?.total ?? 0) / ITEMS_PER_PAGE);
    const thumb = (w: AdminWork) => w.thumbnail_url || w.image_url || w.slides?.[0]?.content || null;
    const busy = moderate.isPending || remove.isPending || closeReport.isPending;

    const tabs: { key: Tab; label: string; n?: number }[] = [
        { key: 'pending', label: 'Menunggu', n: counts.data?.pending },
        { key: 'reports', label: 'Laporan', n: counts.data?.reports },
        { key: 'all', label: 'Semua karya' },
    ];

    return (
        <div>
            <AdminHeader label="[ Konten ]" title={<>Moderasi <Em>Konten</Em></>} lede="Setujui karya baru, tangani laporan, dan kelola Katalog." />

            <div className="oc-fade-up mb-6 flex flex-col gap-5 border-b border-[#0E0E0F] pb-5 md:flex-row md:items-end md:justify-between" style={{ ['--i' as string]: 1 } as React.CSSProperties}>
                <TabBar label="Antrean" items={tabs} value={tab} onChange={(k) => { setTab(k); setPage(1); }} />
                {tab !== 'reports' && (
                    <input
                        type="search"
                        aria-label="Cari karya"
                        placeholder="Cari judul atau pembuat…"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className={`${inputCls} md:max-w-[22rem]`}
                    />
                )}
            </div>

            {failed && <div className="mb-6"><FormError message={failed} /></div>}

            {tab === 'reports' ? (
                reportsQ.isLoading ? (
                    <LoadingMark label="Memuat laporan" />
                ) : reportsQ.isError ? (
                    <EmptyState title="Laporan belum bisa dimuat" hint="Periksa koneksi lalu coba lagi." action={<MonoButton onClick={() => reportsQ.refetch()}>Coba lagi</MonoButton>} />
                ) : (reportsQ.data ?? []).length === 0 ? (
                    <EmptyState title="Tidak ada laporan terbuka" hint="Laporan dari pembaca akan muncul di sini." />
                ) : (
                    <ul>
                        {(reportsQ.data ?? []).map((r, i) => (
                            <li key={r.id} className="oc-fade-up flex flex-col justify-between gap-5 border-b border-[#0E0E0F]/25 py-5 md:flex-row md:items-center" style={{ ['--i' as string]: Math.min(i, 8) } as React.CSSProperties}>
                                <div className="min-w-0">
                                    <Tag tone="danger">{reasonLabel(r.reason)}</Tag>
                                    <Link to={`/karya/${r.work_id}`} target="_blank" className="mt-2 block truncate border-b border-transparent font-display text-xl font-bold tracking-tight hover:border-[#0E0E0F]">{r.works?.title ?? 'Karya sudah dihapus'}</Link>
                                    <div className="mt-1 font-mono text-[11px] text-[#55555A]">oleh {r.works?.author ?? '-'} · dilaporkan {fmtDate(r.created_at)}</div>
                                    {r.detail && <p className="mt-3 max-w-[70ch] text-[15px] leading-relaxed text-[#2B2B2E]">“{r.detail}”</p>}
                                </div>
                                <div className="flex shrink-0 flex-wrap gap-2">
                                    <MonoButton disabled={busy} onClick={() => closeReport.mutate({ id: r.id, status: 'dismissed' })}>Abaikan</MonoButton>
                                    <MonoButton disabled={busy} onClick={() => closeReport.mutate({ id: r.id, status: 'resolved' })}>Tandai selesai</MonoButton>
                                    {r.works && <MonoButton variant="dangerSolid" disabled={busy} onClick={() => setDialog({ kind: 'reject', ids: [r.work_id], title: r.works!.title, fromReport: r.id })}>Tolak karya</MonoButton>}
                                </div>
                            </li>
                        ))}
                    </ul>
                )
            ) : worksQ.isLoading ? (
                <LoadingMark label="Memuat karya" />
            ) : worksQ.isError ? (
                <EmptyState title="Karya belum bisa dimuat" hint="Periksa koneksi lalu coba lagi." action={<MonoButton onClick={() => worksQ.refetch()}>Coba lagi</MonoButton>} />
            ) : works.length === 0 ? (
                <EmptyState title={tab === 'pending' ? 'Tidak ada karya yang menunggu' : 'Tidak ada karya yang ditemukan'} hint={tab === 'pending' ? 'Antrean bersih. Karya baru akan muncul di sini.' : 'Coba kata kunci lain.'} />
            ) : (
                <>
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {works.map((work, i) => (
                            <Rise key={work.id} i={Math.min(i, 8)}>
                                <article className="oc-lift flex h-full flex-col border border-[#0E0E0F] bg-[#EDEDEB]">
                                    <div className="relative aspect-[4/3] overflow-hidden border-b border-[#0E0E0F] bg-[#0E0E0F]">
                                        {thumb(work) ? (
                                            <img src={thumb(work)!} alt={work.title} loading="lazy" className="h-full w-full object-cover" />
                                        ) : (
                                            <div className="grid h-full w-full place-content-center font-mono text-[11px] text-[#EDEDEB]/60">[ {work.type} ]</div>
                                        )}
                                        <span className="absolute left-2 top-2"><Tag tone={STATUS_TONE[work.status]}>{STATUS_LABEL[work.status]}</Tag></span>
                                    </div>
                                    <div className="flex flex-1 flex-col gap-4 p-4">
                                        <div className="min-w-0">
                                            <h3 className="truncate font-display text-lg font-bold tracking-tight">{work.title}</h3>
                                            <div className="mt-1 flex justify-between gap-3 font-mono text-[10px] text-[#55555A]">
                                                <span className="truncate">oleh {work.author}</span>
                                                <span className="flex-none">{fmtDate(work.created_at)}</span>
                                            </div>
                                            {work.status === 'rejected' && work.moderation_note && <p className="mt-2 border-l-2 border-[#B3261E] pl-2 font-mono text-[11px] text-[#7A1810]">Catatan: {work.moderation_note}</p>}
                                        </div>
                                        <div className="mt-auto grid grid-cols-2 gap-2 [&>*:last-child:nth-child(odd)]:col-span-2">
                                            {work.status !== 'published' && (
                                                <MonoButton variant="ink" disabled={busy} title="Setujui" onClick={() => moderate.mutate({ ids: [work.id], status: 'published' })}>Setujui</MonoButton>
                                            )}
                                            {work.status !== 'rejected' && (
                                                <MonoButton disabled={busy} title="Tolak" onClick={() => setDialog({ kind: 'reject', ids: [work.id], title: work.title })}>Tolak</MonoButton>
                                            )}
                                            <MonoLink to={`/karya/${work.id}`} newTab title="Lihat" ariaLabel={`Lihat ${work.title}`}>Lihat</MonoLink>
                                            {isAdmin && (
                                                <MonoButton variant="danger" disabled={busy} title="Hapus" aria-label={`Hapus ${work.title}`} onClick={() => setDialog({ kind: 'delete', id: work.id, title: work.title })}>Hapus</MonoButton>
                                            )}
                                        </div>
                                    </div>
                                </article>
                            </Rise>
                        ))}
                    </div>
                    <Pager page={page} totalPages={totalPages} hasMore={!worksQ.isPlaceholderData && page < totalPages} onPageChange={setPage} loading={worksQ.isPlaceholderData} />
                </>
            )}

            {dialog?.kind === 'reject' && (
                <RejectDialog
                    key={dialog.ids.join()}
                    title={dialog.title}
                    busy={busy}
                    onClose={closeDialog}
                    onConfirm={(note) => { moderate.mutate({ ids: dialog.ids, status: 'rejected', note, reportId: dialog.fromReport }); setDialog(null); }}
                />
            )}
            {dialog?.kind === 'delete' && (
                <ConfirmDialog
                    label="Hapus karya"
                    title="Hapus permanen?"
                    body={<>“{dialog.title}” akan dihapus dari database. Tindakan ini tidak bisa dibatalkan (tercatat di log audit). Bila ragu, pilih Tolak.</>}
                    confirmLabel="Ya, hapus"
                    busyLabel="Menghapus…"
                    busy={remove.isPending}
                    error={remove.isError ? 'Gagal menghapus karya. Coba lagi.' : null}
                    onConfirm={() => remove.mutate(dialog.id)}
                    onClose={closeDialog}
                />
            )}
            {noticeNode}
        </div>
    );
};
