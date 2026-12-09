import React, { useEffect, useState } from 'react';
import { Search, Trash2, Eye, Loader2, AlertTriangle, Check, X, Flag } from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../components/AuthProvider';
import { Pagination } from '../../components/Pagination';
import { useSystemLog } from '../../components/SystemLogProvider';
import { REPORT_REASONS } from '../../components/modern/ReportDialog';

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
const STATUS_CLS: Record<string, string> = {
    pending: 'bg-amber-400/20 text-amber-300 border-amber-400/30',
    published: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/30',
    rejected: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
};

type Dialog =
    | { kind: 'reject'; ids: string[]; title: string; fromReport?: string }
    | { kind: 'delete'; id: string; title: string }
    | null;

export const Content = () => {
    const queryClient = useQueryClient();
    const { profile } = useAuth();
    const isAdmin = profile?.role === 'admin';
    const [tab, setTab] = useState<Tab>('pending');
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [page, setPage] = useState(1);
    const [dialog, setDialog] = useState<Dialog>(null);
    const [note, setNote] = useState('');
    const [failed, setFailed] = useState<string | null>(null);
    const { addLog } = useSystemLog();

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

    const counts = useQuery({
        queryKey: ['admin-queue-counts'],
        queryFn: async () => {
            const [p, r] = await Promise.all([
                supabase.from('works').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
                supabase.from('work_reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
            ]);
            return { pending: p.count ?? 0, reports: r.count ?? 0 };
        },
        refetchInterval: 60_000,
    });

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
            addLog(v.status === 'published' ? 'Karya disetujui.' : 'Karya ditolak.', 'success');
            setFailed(null);
            refresh();
        },
        onError: () => { setFailed('Aksi gagal. Periksa koneksi atau izinmu, lalu coba lagi.'); addLog('Moderasi gagal.', 'error'); },
    });

    const closeReport = useMutation({
        mutationFn: async (v: { id: string; status: 'resolved' | 'dismissed' }) => {
            const { error } = await supabase.from('work_reports').update({ status: v.status, resolved_by: profile?.id ?? null, resolved_at: new Date().toISOString() }).eq('id', v.id);
            if (error) throw error;
        },
        onSuccess: () => { setFailed(null); refresh(); },
        onError: () => setFailed('Laporan gagal diperbarui.'),
    });

    const remove = useMutation({
        mutationFn: async (id: string) => {
            const { error } = await supabase.from('works').delete().eq('id', id);
            if (error) throw error;
        },
        onSuccess: () => { addLog('Karya dihapus.', 'success'); setFailed(null); setDialog(null); refresh(); },
        onError: () => { setFailed('Gagal menghapus karya.'); addLog('Gagal menghapus karya.', 'error'); },
    });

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
        <div className="space-y-8 pb-20">
            <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
                    <h1 className="text-4xl font-black tracking-tight mb-2">Moderasi Konten</h1>
                    <p className="text-gray-500 text-lg">Setujui karya baru, tangani laporan, dan kelola Katalog.</p>
                </motion.div>
                <div role="tablist" aria-label="Antrean" className="flex bg-white/5 p-1.5 rounded-2xl border border-white/[0.05] overflow-x-auto no-scrollbar">
                    {tabs.map((t) => (
                        <button
                            key={t.key}
                            role="tab"
                            aria-selected={tab === t.key}
                            onClick={() => { setTab(t.key); setPage(1); }}
                            className={`px-5 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${tab === t.key ? 'bg-white text-black shadow-xl' : 'text-gray-500 hover:text-white'}`}
                        >
                            {t.label}{t.n ? <span className="ml-2 rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] text-white">{t.n}</span> : null}
                        </button>
                    ))}
                </div>
            </header>

            {failed && <div role="alert" className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-5 py-3 text-sm text-rose-300">{failed}</div>}

            {tab !== 'reports' && (
                <div className="relative group">
                    <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-gray-500" size={20} />
                    <input
                        type="text"
                        aria-label="Cari karya"
                        placeholder="Cari berdasarkan judul atau pembuat..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full bg-white/[0.02] border border-white/[0.05] rounded-[2rem] py-4 pl-16 pr-6 text-white text-base focus:outline-none focus:border-rose-500/50 placeholder:text-gray-700"
                    />
                </div>
            )}

            {tab === 'reports' ? (
                reportsQ.isLoading ? (
                    <div className="flex justify-center py-32"><Loader2 className="animate-spin text-rose-500" size={36} /></div>
                ) : (reportsQ.data ?? []).length === 0 ? (
                    <div className="text-center py-32 border-2 border-dashed border-white/5 rounded-[3rem]">
                        <Flag className="mx-auto mb-4 text-gray-800" size={44} />
                        <p className="text-gray-600 font-black uppercase tracking-[0.2em] text-sm">Tidak ada laporan terbuka</p>
                    </div>
                ) : (
                    <ul className="space-y-4">
                        {(reportsQ.data ?? []).map((r) => (
                            <li key={r.id} className="rounded-[2rem] border border-white/[0.06] bg-white/[0.02] p-6 flex flex-col md:flex-row md:items-center gap-5 justify-between">
                                <div className="min-w-0">
                                    <div className="text-[10px] font-black uppercase tracking-widest text-rose-400">{reasonLabel(r.reason)}</div>
                                    <Link to={`/karya/${r.work_id}`} target="_blank" className="mt-1 block truncate text-lg font-black hover:text-rose-400">{r.works?.title ?? 'Karya sudah dihapus'}</Link>
                                    <div className="text-xs text-gray-500">oleh {r.works?.author ?? '-'} · dilaporkan {new Date(r.created_at).toLocaleDateString('id-ID')}</div>
                                    {r.detail && <p className="mt-2 max-w-[70ch] text-sm text-gray-300">“{r.detail}”</p>}
                                </div>
                                <div className="flex flex-wrap gap-2 shrink-0">
                                    <button disabled={busy} onClick={() => closeReport.mutate({ id: r.id, status: 'dismissed' })} className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold hover:bg-white/10 disabled:opacity-50">Abaikan</button>
                                    <button disabled={busy} onClick={() => closeReport.mutate({ id: r.id, status: 'resolved' })} className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold hover:bg-white/10 disabled:opacity-50">Tandai selesai</button>
                                    {r.works && <button disabled={busy} onClick={() => { setNote(''); setDialog({ kind: 'reject', ids: [r.work_id], title: r.works!.title, fromReport: r.id }); }} className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white hover:bg-rose-600 disabled:opacity-50">Tolak karya</button>}
                                </div>
                            </li>
                        ))}
                    </ul>
                )
            ) : worksQ.isLoading ? (
                <div className="flex justify-center py-32"><Loader2 className="animate-spin text-rose-500" size={36} /></div>
            ) : worksQ.isError ? (
                <div className="text-center py-32 text-gray-400">Karya belum bisa dimuat. <button onClick={() => worksQ.refetch()} className="underline">Coba lagi</button></div>
            ) : works.length === 0 ? (
                <div className="text-center py-32 border-2 border-dashed border-white/5 rounded-[3rem]">
                    <AlertTriangle className="mx-auto mb-4 text-gray-800" size={44} />
                    <p className="text-gray-600 font-black uppercase tracking-[0.2em] text-sm">{tab === 'pending' ? 'Tidak ada karya yang menunggu' : 'Tidak ada karya yang ditemukan'}</p>
                </div>
            ) : (
                <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                        {works.map((work) => (
                            <div key={work.id} className="bg-white/[0.02] border border-white/[0.05] rounded-[2rem] overflow-hidden flex flex-col">
                                <div className="aspect-[4/3] bg-black relative overflow-hidden m-3 mb-0 rounded-[1.5rem]">
                                    {thumb(work) ? (
                                        <img src={thumb(work)!} alt={work.title} loading="lazy" className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="w-full h-full grid place-content-center bg-zinc-900 text-[10px] font-mono uppercase tracking-widest text-white/40">{work.type}</div>
                                    )}
                                    <span className={`absolute top-3 left-3 px-3 py-1 text-[9px] font-black uppercase tracking-widest rounded-full border ${STATUS_CLS[work.status]}`}>{STATUS_LABEL[work.status]}</span>
                                </div>
                                <div className="p-5 flex flex-col gap-3 flex-1">
                                    <div className="min-w-0">
                                        <h3 className="font-black text-white truncate">{work.title}</h3>
                                        <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-gray-500">
                                            <span className="truncate">oleh {work.author}</span>
                                            <span className="font-mono text-gray-600">{new Date(work.created_at).toLocaleDateString('id-ID')}</span>
                                        </div>
                                        {work.status === 'rejected' && work.moderation_note && <p className="mt-2 text-xs text-rose-300">Catatan: {work.moderation_note}</p>}
                                    </div>
                                    <div className="mt-auto flex flex-wrap items-center gap-2">
                                        {work.status !== 'published' && (
                                            <button disabled={busy} onClick={() => moderate.mutate({ ids: [work.id], status: 'published' })} className="min-w-[88px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-black hover:bg-emerald-400 disabled:opacity-50" title="Setujui">
                                                <Check size={14} /> Setujui
                                            </button>
                                        )}
                                        {work.status !== 'rejected' && (
                                            <button disabled={busy} onClick={() => { setNote(''); setDialog({ kind: 'reject', ids: [work.id], title: work.title }); }} className="min-w-[88px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs font-bold hover:bg-white/10 disabled:opacity-50" title="Tolak">
                                                <X size={14} /> Tolak
                                            </button>
                                        )}
                                        <Link to={`/karya/${work.id}`} target="_blank" className="grid h-9 w-9 place-content-center rounded-xl border border-white/15 hover:bg-white/10" title="Lihat" aria-label={`Lihat ${work.title}`}><Eye size={16} /></Link>
                                        {isAdmin && (
                                            <button disabled={busy} onClick={() => setDialog({ kind: 'delete', id: work.id, title: work.title })} className="grid h-9 w-9 place-content-center rounded-xl bg-rose-500/90 text-white hover:bg-rose-500 disabled:opacity-50" title="Hapus" aria-label={`Hapus ${work.title}`}><Trash2 size={16} /></button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="pb-8">
                        <Pagination page={page} totalPages={totalPages} hasMore={!worksQ.isPlaceholderData && page < totalPages} onPageChange={setPage} loading={worksQ.isPlaceholderData} />
                    </div>
                </>
            )}

            {dialog && (
                <div role="dialog" aria-modal="true" aria-label={dialog.kind === 'reject' ? 'Tolak karya' : 'Hapus karya'} className="fixed inset-0 z-[100] grid place-items-center bg-black/70 p-4" onClick={(e) => e.target === e.currentTarget && !busy && setDialog(null)}>
                    <div className="w-full max-w-md rounded-[2rem] border border-white/10 bg-[#0c0c0c] p-7">
                        {dialog.kind === 'reject' ? (
                            <>
                                <h2 className="text-xl font-black">Tolak karya ini?</h2>
                                <p className="mt-2 text-sm text-gray-400">“{dialog.title}” tidak akan tampil di Katalog. Pembuat bisa memperbaiki lalu menyimpan ulang agar ditinjau lagi.</p>
                                <label className="mt-4 block text-xs font-bold uppercase tracking-widest text-gray-500">Catatan untuk pembuat (opsional)
                                    <textarea value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} rows={3} className="mt-2 w-full rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm normal-case tracking-normal text-white focus:outline-none focus:border-rose-500/50" />
                                </label>
                                <div className="mt-5 flex gap-3">
                                    <button disabled={busy} onClick={() => { moderate.mutate({ ids: dialog.ids, status: 'rejected', note, reportId: dialog.fromReport }); setDialog(null); }} className="rounded-xl bg-rose-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-600 disabled:opacity-50">Tolak karya</button>
                                    <button onClick={() => setDialog(null)} className="rounded-xl border border-white/15 px-5 py-2.5 text-sm font-bold hover:bg-white/10">Batal</button>
                                </div>
                            </>
                        ) : (
                            <>
                                <h2 className="text-xl font-black">Hapus permanen?</h2>
                                <p className="mt-2 text-sm text-gray-400">“{dialog.title}” akan dihapus dari database. Tindakan ini tidak bisa dibatalkan (tercatat di log audit). Bila ragu, pilih Tolak.</p>
                                <div className="mt-5 flex gap-3">
                                    <button disabled={busy} onClick={() => remove.mutate(dialog.id)} className="rounded-xl bg-rose-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-600 disabled:opacity-50">{remove.isPending ? 'Menghapus…' : 'Ya, hapus'}</button>
                                    <button disabled={busy} onClick={() => setDialog(null)} className="rounded-xl border border-white/15 px-5 py-2.5 text-sm font-bold hover:bg-white/10">Batal</button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
