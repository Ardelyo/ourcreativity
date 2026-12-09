import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { Em, EmptyState, LoadingMark, Rise, SectionRule } from '../../components/modern/ui';
import { AdminHeader, Avatar, CountUp, MonoButton } from '../../components/admin/ui';

interface Stat { label: string; value: number; note: string; to: string; alert?: boolean }
interface Activity { user: string | null; action: string; time: Date }

const formatTime = (date: Date) => {
    const diff = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diff < 60) return 'Baru saja';
    if (diff < 3600) return `${Math.floor(diff / 60)} menit lalu`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
    return date.toLocaleDateString('id-ID');
};

const SHORTCUTS: { to: string; label: string; hint: string }[] = [
    { to: '/admin/content', label: 'Antrean konten', hint: 'Setujui, tolak, dan tangani laporan' },
    { to: '/admin/users', label: 'Pengguna', hint: 'Peran dan persetujuan member' },
    { to: '/admin/announcements', label: 'Pengumuman', hint: 'Tulis dan atur tampilan berita' },
    { to: '/admin/settings', label: 'Pengaturan', hint: 'Fitur dan mode pemeliharaan' },
];

export const Dashboard = () => {
    const { data, isLoading: loading, isError, refetch } = useQuery({
        queryKey: ['admin-stats'],
        queryFn: async () => {
            const [
                { count: totalUsers },
                { count: pendingUsers },
                { count: activeAnnouncements },
                { count: totalWorks },
                { data: latestWorks },
                { data: latestUsers }
            ] = await Promise.all([
                supabase.from('profiles').select('id', { count: 'exact', head: true }),
                supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('is_approved', false),
                supabase.from('announcements').select('id', { count: 'exact', head: true }).eq('is_active', true),
                supabase.from('works').select('id', { count: 'exact', head: true }),
                supabase.from('works').select('title, author, created_at').order('created_at', { ascending: false }).limit(5),
                supabase.from('profiles').select('username, updated_at').order('updated_at', { ascending: false }).limit(5)
            ]);

            const stats: Stat[] = [
                { label: 'Total Pengguna', value: totalUsers || 0, note: 'Terdaftar di platform', to: '/admin/users' },
                { label: 'Member Tertunda', value: pendingUsers || 0, note: pendingUsers ? 'Perlu tindakan' : 'Bersih', to: '/admin/users', alert: !!pendingUsers },
                { label: 'Pengumuman Aktif', value: activeAnnouncements || 0, note: 'Tampil di situs', to: '/admin/announcements' },
                { label: 'Total Karya', value: totalWorks || 0, note: 'Semua status', to: '/admin/content' },
            ];

            const activities: Activity[] = [
                ...(latestWorks || []).map(w => ({ user: w.author as string | null, action: `Mengunggah karya: ${w.title}`, time: new Date(w.created_at) })),
                ...(latestUsers || []).map(u => ({ user: u.username as string | null, action: 'Memperbarui profil / Bergabung', time: new Date(u.updated_at) }))
            ].sort((a, b) => b.time.getTime() - a.time.getTime()).slice(0, 5);

            return { stats, activities };
        }
    });

    const stats = data?.stats;
    const recentActivity = data?.activities || [];

    return (
        <div>
            <AdminHeader label="[ 01 ] Beranda" title={<>Ringkasan <Em>Sistem</Em></>} lede="Data langsung dari platform: pengguna, karya, dan pengumuman." />

            {isError && (
                <div className="mb-8">
                    <EmptyState title="Data belum bisa dimuat" hint="Periksa koneksi lalu coba lagi." action={<MonoButton onClick={() => refetch()}>Coba lagi</MonoButton>} />
                </div>
            )}

            {/* Blok angka */}
            <section aria-label="Statistik" className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4 lg:gap-x-6">
                {(stats ?? [0, 1, 2, 3].map((i) => ({ label: ['Total Pengguna', 'Member Tertunda', 'Pengumuman Aktif', 'Total Karya'][i], value: 0, note: 'Memuat…', to: '/admin' }) as Stat)).map((s, i) => (
                    <Rise key={s.label} i={i}>
                        <Link
                            to={s.to}
                            className={`oc-lift group block border-t-2 border-[#0E0E0F] px-3 pb-4 pt-3 ${s.alert ? 'bg-[#FFE98A]' : 'bg-transparent'}`}
                        >
                            <div className="font-mono text-[11px]">[ {s.label} ]</div>
                            <div className="mt-6 font-display text-[clamp(2.8rem,6.5vw,5.5rem)] font-bold leading-[0.85] tracking-[-0.06em] tabular-nums">
                                {stats ? <CountUp value={s.value} /> : <span className="oc-pulse text-[#0E0E0F]/30">00</span>}
                            </div>
                            <div className="mt-4 flex items-center justify-between border-t border-[#0E0E0F]/25 pt-2 font-mono text-[10px] text-[#55555A]">
                                <span className={s.alert ? 'text-[#0E0E0F]' : ''}>{s.note}</span>
                                <span aria-hidden className="transition-transform duration-300 group-hover:translate-x-1">→</span>
                            </div>
                        </Link>
                    </Rise>
                ))}
            </section>

            <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-14">
                {/* Aktivitas terbaru */}
                <Rise i={4}>
                    <SectionRule label="[ Aktivitas terbaru ]" aside={<button type="button" onClick={() => refetch()} className="oc-touch border-b border-[#0E0E0F] pb-0.5 text-[#0E0E0F]">Segarkan</button>} />
                    {loading ? (
                        <LoadingMark label="Menyinkronkan" />
                    ) : recentActivity.length > 0 ? (
                        <ul>
                            {recentActivity.map((item, i) => (
                                <li key={`${item.time.getTime()}-${i}`} className="oc-fade-up flex items-center gap-4 border-b border-[#0E0E0F]/20 py-4" style={{ ['--i' as string]: i + 5 } as React.CSSProperties}>
                                    <Avatar name={item.user || '?'} size={40} />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-display text-[15px] font-semibold tracking-tight">{item.user || 'Seseorang'}</p>
                                        <p className="truncate font-mono text-[11px] text-[#55555A]">{item.action}</p>
                                    </div>
                                    <time className="flex-none text-right font-mono text-[10px] text-[#55555A]">{formatTime(item.time)}</time>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="py-10"><EmptyState title="Belum ada aktivitas baru" hint="Karya dan profil terbaru akan muncul di sini." /></div>
                    )}
                </Rise>

                {/* Pintasan */}
                <Rise i={5}>
                    <SectionRule label="[ Pintasan ]" />
                    <ul>
                        {SHORTCUTS.map((s) => (
                            <li key={s.to} className="border-b border-[#0E0E0F]/20">
                                <Link to={s.to} className="oc-touch group flex items-center justify-between gap-4 py-4">
                                    <span className="min-w-0">
                                        <span className="block font-display text-[17px] font-semibold tracking-tight">{s.label}</span>
                                        <span className="block font-mono text-[11px] text-[#55555A]">{s.hint}</span>
                                    </span>
                                    <span aria-hidden className="font-mono transition-transform duration-300 group-hover:translate-x-1">→</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </Rise>
            </div>
        </div>
    );
};
