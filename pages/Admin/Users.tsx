import React, { useCallback, useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { Em, EmptyState, LoadingMark, Rise, Tag } from '../../components/modern/ui';
import { inputCls } from '../../components/modern/AuthShell';
import { AdminHeader, Avatar, ConfirmDialog, MonoButton, Pager, TabBar, fmtDate, useNotice } from '../../components/admin/ui';

type Filter = 'all' | 'pending' | 'approved' | 'admin';
type Action = 'approve' | 'reject' | 'make_admin' | 'remove_admin';

interface UserRow {
    id: string;
    username: string;
    avatar_url: string | null;
    is_approved: boolean;
    role: string;
    updated_at: string | null;
}

const ITEMS_PER_PAGE = 20;
const FILTERS: { key: Filter; label: string }[] = [
    { key: 'all', label: 'Semua' },
    { key: 'pending', label: 'Tinjauan' },
    { key: 'admin', label: 'Admin' },
];
const ROLE_LABEL: Record<string, string> = { admin: 'Admin', moderator: 'Moderator', member: 'Member' };

// Sel tabel: di HP berbaris menumpuk dengan label kecil di kiri (data-label), di md ke atas menjadi kolom tabel biasa.
const cell = 'flex items-center justify-between gap-4 py-1.5 before:font-mono before:text-[10px] before:text-[#55555A] before:content-[attr(data-label)] md:table-cell md:py-4 md:pr-4 md:before:hidden';

export const Users = () => {
    const queryClient = useQueryClient();
    const [searchQuery, setSearchQuery] = useState('');
    const [filter, setFilter] = useState<Filter>('all'); // all, pending, approved, admin
    const [page, setPage] = useState(1);
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [toDelete, setToDelete] = useState<UserRow | null>(null);
    const { notify, node: noticeNode } = useNotice();

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchQuery);
            setPage(1); // Reset to page 1 on search
        }, 500);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    // Query for Users
    const { data, isLoading, isError, refetch, isPlaceholderData } = useQuery({
        queryKey: ['users', page, filter, debouncedSearch],
        queryFn: async () => {
            let query = supabase
                .from('profiles')
                .select('id, username, avatar_url, is_approved, role, updated_at', { count: 'exact' })
                .order('updated_at', { ascending: false })
                .range((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE - 1);

            if (filter === 'pending') {
                query = query.eq('is_approved', false);
            } else if (filter === 'approved') {
                query = query.eq('is_approved', true);
            } else if (filter === 'admin') {
                query = query.eq('role', 'admin');
            }

            if (debouncedSearch) {
                // Use ILIKE for search causing minimal conflict with indexes
                query = query.ilike('username', `%${debouncedSearch}%`);
            }

            const { data, error, count } = await query;
            if (error) throw error;
            return { users: (data ?? []) as UserRow[], total: count };
        },
        placeholderData: keepPreviousData, // Keep showing previous page data while loading next
    });

    const users = data?.users || [];
    const totalCount = data?.total || 0;
    const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE);

    // Mutation for Actions
    const mutation = useMutation({
        mutationFn: async ({ userId, updates }: { userId: string; updates: Record<string, unknown> }) => {
            const { error } = await supabase
                .from('profiles')
                .update(updates)
                .eq('id', userId);
            if (error) throw error;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            notify('Status pengguna diperbarui.');
        },
        onError: (error) => {
            console.error('Action failed:', error);
            notify('Gagal mengubah status pengguna.', 'error');
        }
    });

    const deleteMutation = useMutation({
        mutationFn: async (userId: string) => {
            const { error } = await supabase
                .from('profiles')
                .delete()
                .eq('id', userId);
            if (error) throw error;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            setToDelete(null);
            notify('Pengguna berhasil dihapus.');
        },
        onError: (error) => {
            console.error('Delete failed:', error);
        }
    });

    const handleAction = (userId: string, action: Action) => {
        let updates = {};
        if (action === 'approve') updates = { is_approved: true };
        if (action === 'reject') updates = { is_approved: false };
        if (action === 'make_admin') updates = { role: 'admin' };
        if (action === 'remove_admin') updates = { role: 'member' };
        mutation.mutate({ userId, updates });
    };

    const closeDelete = useCallback(() => setToDelete(null), []);

    return (
        <div>
            <AdminHeader label="[ Pengguna ]" title={<>Manajemen <Em>Pengguna</Em></>} lede="Kelola akses, peran, dan status kurasi member." />

            <div className="oc-fade-up mb-2 flex flex-col gap-5 border-b border-[#0E0E0F] pb-5 md:flex-row md:items-end md:justify-between" style={{ ['--i' as string]: 1 } as React.CSSProperties}>
                <TabBar kind="filter" label="Saring pengguna" items={FILTERS} value={filter} onChange={(k) => { setFilter(k); setPage(1); }} />
                <input
                    type="search"
                    aria-label="Cari pengguna"
                    placeholder="Cari berdasarkan username…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={`${inputCls} md:max-w-[22rem]`}
                />
            </div>

            {isLoading ? (
                <LoadingMark label="Memuat pengguna" />
            ) : isError ? (
                <div className="py-10"><EmptyState title="Pengguna belum bisa dimuat" hint="Periksa koneksi lalu coba lagi." action={<MonoButton onClick={() => refetch()}>Coba lagi</MonoButton>} /></div>
            ) : users.length === 0 ? (
                <div className="py-10"><EmptyState title="Data tidak ditemukan" hint="Coba filter atau kata kunci lain." /></div>
            ) : (
                <Rise i={2}>
                    <table className="w-full border-collapse text-left">
                        <caption className="sr-only">Daftar pengguna</caption>
                        <thead className="hidden md:table-header-group">
                            <tr className="border-b-2 border-[#0E0E0F] font-mono text-[11px]">
                                <th scope="col" className="py-3 pr-4 font-normal">Pengguna</th>
                                <th scope="col" className="py-3 pr-4 font-normal">Peran</th>
                                <th scope="col" className="py-3 pr-4 font-normal">Status</th>
                                <th scope="col" className="py-3 pr-4 font-normal">Diperbarui</th>
                                <th scope="col" className="py-3 text-right font-normal">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="block md:table-row-group">
                            {users.map((user) => (
                                <tr key={user.id} className="block border-b border-[#0E0E0F]/25 py-4 transition-colors duration-300 hover:bg-[#0E0E0F]/[0.04] md:table-row md:py-0">
                                    <td className="flex items-center gap-4 pb-2 md:table-cell md:py-4 md:pr-4 md:pb-4">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <Avatar url={user.avatar_url} name={user.username} size={44} />
                                            <div className="min-w-0 truncate font-display text-lg font-bold tracking-tight">{user.username}</div>
                                        </div>
                                    </td>
                                    <td data-label="Peran" className={cell}>
                                        <Tag tone={user.role === 'admin' ? 'ink' : 'quiet'}>{ROLE_LABEL[user.role] ?? user.role}</Tag>
                                    </td>
                                    <td data-label="Status" className={cell}>
                                        {user.is_approved ? (
                                            <span className="inline-flex items-center gap-2 font-mono text-[11px]"><span aria-hidden className="h-2 w-2 bg-[#0E0E0F]" /> Aktif</span>
                                        ) : (
                                            <span className="inline-flex items-center gap-2 font-mono text-[11px]"><span aria-hidden className="oc-pulse h-2 w-2 bg-[#FFE98A] outline outline-1 outline-[#0E0E0F]" /> Tinjauan</span>
                                        )}
                                    </td>
                                    <td data-label="Diperbarui" className={`${cell} font-mono text-[11px] text-[#55555A]`}>
                                        {fmtDate(user.updated_at)}
                                    </td>
                                    <td className="flex flex-wrap gap-2 pt-3 md:table-cell md:py-4 md:text-right md:whitespace-nowrap">
                                        {!user.is_approved ? (
                                            <MonoButton variant="ink" title="Setujui" onClick={() => handleAction(user.id, 'approve')} disabled={mutation.isPending}>Setujui</MonoButton>
                                        ) : (
                                            <MonoButton title="Batalkan Persetujuan" onClick={() => handleAction(user.id, 'reject')} disabled={mutation.isPending}>Batalkan</MonoButton>
                                        )}
                                        <MonoButton
                                            className="md:ml-2"
                                            title={user.role === 'admin' ? 'Cabut Admin' : 'Jadikan Admin'}
                                            onClick={() => handleAction(user.id, user.role === 'admin' ? 'remove_admin' : 'make_admin')}
                                            disabled={mutation.isPending}
                                        >
                                            {user.role === 'admin' ? 'Cabut admin' : 'Jadikan admin'}
                                        </MonoButton>
                                        <MonoButton className="md:ml-2" variant="danger" title="Hapus Pengguna" aria-label={`Hapus pengguna ${user.username}`} onClick={() => { deleteMutation.reset(); setToDelete(user); }} disabled={deleteMutation.isPending}>Hapus</MonoButton>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <Pager page={page} totalPages={totalPages} hasMore={!isPlaceholderData && page < totalPages} onPageChange={setPage} loading={isPlaceholderData} />
                </Rise>
            )}

            {toDelete && (
                <ConfirmDialog
                    label="Hapus pengguna"
                    title="Hapus pengguna permanen?"
                    body={<>Profil @{toDelete.username} akan dihapus secara permanen dan semua data profilnya hilang. Tindakan ini tidak bisa dibatalkan.</>}
                    confirmLabel="Ya, hapus"
                    busyLabel="Menghapus…"
                    busy={deleteMutation.isPending}
                    error={deleteMutation.isError ? 'Gagal menghapus pengguna. Coba lagi.' : null}
                    onConfirm={() => deleteMutation.mutate(toDelete.id)}
                    onClose={closeDelete}
                />
            )}
            {noticeNode}
        </div>
    );
};
