import React, { useCallback, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { Dialog, DialogHead } from './modern/Dialog';
import { useQueueCounts } from './admin/useQueueCounts';

interface NavItem { label: string; path: string }

const ALL_ITEMS: NavItem[] = [
    { label: 'Beranda', path: '/admin' },
    { label: 'Pengguna', path: '/admin/users' },
    { label: 'Konten', path: '/admin/content' },
    { label: 'Pengumuman', path: '/admin/announcements' },
    { label: 'Pengaturan', path: '/admin/settings' },
];

const Wordmark: React.FC<{ onNavigate?: () => void }> = ({ onNavigate }) => (
    <Link to="/" onClick={onNavigate} className="group/logo flex items-center gap-2.5 font-display text-[15px] font-bold tracking-tight">
        <img src="/brand/oc-mark.png" alt="" width={40} height={22} className="h-[22px] w-auto transition-transform duration-500 group-hover/logo:-rotate-12 group-hover/logo:scale-110" />
        OurCreativity
    </Link>
);

interface RailProps {
    items: NavItem[];
    isActive: (path: string) => boolean;
    queue: number;
    username?: string;
    onNavigate?: () => void;
    onSignOut: () => void;
}

// Daftar menu + tautan bawah. Dipakai sama oleh rel desktop dan lembar menu HP.
const RailBody: React.FC<RailProps> = ({ items, isActive, queue, username, onNavigate, onSignOut }) => (
    <>
        <nav aria-label="Menu pengurus" className="flex-1 overflow-y-auto py-4">
            <ul className="grid">
                {items.map((item, i) => {
                    const on = isActive(item.path);
                    return (
                        <li key={item.path} className="oc-fade-up" style={{ ['--i' as string]: i } as React.CSSProperties}>
                            <Link
                                to={item.path}
                                onClick={onNavigate}
                                aria-current={on ? 'page' : undefined}
                                className={`oc-touch group flex items-center gap-3 border-y border-transparent px-5 py-3 font-mono text-[11px] transition-colors duration-300 ${on ? 'bg-[#0E0E0F] text-[#EDEDEB]' : 'hover:bg-[#0E0E0F]/[0.06]'}`}
                            >
                                <span className={on ? 'text-[#EDEDEB]/60' : 'text-[#55555A]'}>{String(i + 1).padStart(2, '0')}</span>
                                <span className={`border-b pb-0.5 ${on ? 'border-[#EDEDEB]' : 'border-transparent group-hover:border-[#0E0E0F]'}`}>{item.label}</span>
                                {item.path === '/admin/content' && queue > 0 && (
                                    <span aria-label={`${queue} perlu ditinjau`} className="ml-auto inline-flex items-center gap-1.5 bg-[#FFE98A] px-1.5 py-0.5 text-[10px] text-[#0E0E0F]">
                                        <span aria-hidden className="oc-pulse h-1.5 w-1.5 bg-[#B3261E]" />
                                        {queue}
                                    </span>
                                )}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </nav>
        <div className="grid gap-3 border-t border-[#0E0E0F] px-5 py-4 font-mono text-[11px]">
            {username && <span className="truncate text-[#55555A]">Masuk sebagai @{username}</span>}
            <Link to="/" onClick={onNavigate} className="w-fit border-b border-[#0E0E0F] pb-0.5">← Kembali ke situs</Link>
            <button type="button" onClick={onSignOut} className="oc-touch w-fit border-b border-transparent pb-0.5 text-left text-[#B3261E] hover:border-[#B3261E]">Keluar</button>
        </div>
    </>
);

export const AdminLayout = () => {
    const location = useLocation();
    const { signOut, profile } = useAuth();
    const [menuOpen, setMenuOpen] = useState(false);
    const counts = useQueueCounts();

    // Moderator hanya melihat antrean konten.
    const items = profile?.role === 'admin' ? ALL_ITEMS : ALL_ITEMS.filter((i) => i.path === '/admin/content');
    const queue = (counts.data?.pending ?? 0) + (counts.data?.reports ?? 0);
    const roleLabel = profile?.role === 'admin' ? 'Pengurus' : 'Moderator';

    const isActive = (path: string) => (path === '/admin' ? location.pathname === '/admin' : location.pathname.startsWith(path));
    const closeMenu = useCallback(() => setMenuOpen(false), []);
    const rail: RailProps = { items, isActive, queue, username: profile?.username, onSignOut: () => { void signOut(); } };

    return (
        <div className="min-h-screen bg-[#EDEDEB] text-[#0E0E0F] md:grid md:grid-cols-[240px_minmax(0,1fr)]">
            {/* Rel desktop */}
            <aside className="hidden border-r border-[#0E0E0F] md:sticky md:top-0 md:flex md:h-screen md:flex-col">
                <div className="border-b border-[#0E0E0F] px-5 pb-4 pt-6">
                    <Wordmark />
                    <div className="mt-3 font-mono text-[11px] text-[#55555A]">[ {roleLabel} ]</div>
                </div>
                <RailBody {...rail} />
            </aside>

            <div className="flex min-w-0 flex-col">
                {/* Bilah atas HP */}
                <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[#0E0E0F] bg-[#EDEDEB]/95 px-4 backdrop-blur md:hidden">
                    <div className="min-w-0">
                        <Wordmark />
                    </div>
                    <button
                        type="button"
                        onClick={() => setMenuOpen(true)}
                        aria-haspopup="dialog"
                        aria-expanded={menuOpen}
                        className="oc-press oc-touch flex items-center gap-2 border border-[#0E0E0F] px-3 py-1.5 font-mono text-[11px]"
                    >
                        {queue > 0 && <span aria-label={`${queue} perlu ditinjau`} className="bg-[#FFE98A] px-1.5 py-0.5 text-[10px]">{queue}</span>}
                        [ Menu ]
                    </button>
                </header>

                <main className="min-w-0 flex-1 px-4 pb-24 pt-6 md:px-10 md:pb-16 md:pt-10">
                    <div className="mx-auto w-full max-w-[1180px]">
                        <Outlet />
                    </div>
                </main>
            </div>

            {menuOpen && (
                <Dialog label="Menu pengurus" onClose={closeMenu}>
                    <DialogHead title={`OurCreativity · ${roleLabel}`} onClose={closeMenu} />
                    <div className="flex flex-col">
                        <RailBody {...rail} onNavigate={closeMenu} />
                    </div>
                </Dialog>
            )}
        </div>
    );
};

