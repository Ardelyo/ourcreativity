import React, { useCallback, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogHead } from '../../components/modern/Dialog';
import { Em, EmptyState, LoadingMark, Rise, Tag } from '../../components/modern/ui';
import { FormError } from '../../components/modern/AuthShell';
import { AdminHeader, ConfirmDialog, MonoButton, Switch, boxField, fmtDate, useNotice } from '../../components/admin/ui';

interface AnnouncementRow {
    id?: string;
    title: string;
    subtitle: string | null;
    description: string | null;
    content: string | null;
    date?: string;
    type: string;
    category: string | null;
    status: string;
    color: string | null;
    highlights: string[] | string | null;
    is_active: boolean;
}

type FormState = Omit<AnnouncementRow, 'highlights'> & { highlights: string };

const EMPTY_FORM: FormState = {
    title: '',
    subtitle: '',
    description: '',
    content: '',
    type: 'announcement',
    category: 'General',
    status: 'Baru',
    color: 'from-purple-500 to-blue-500',
    highlights: '',
    is_active: true
};

const STATUS_LABEL: Record<string, string> = { Baru: 'Baru', Update: 'Pembaruan', Maintenance: 'Pemeliharaan', Event: 'Acara' };

const Label: React.FC<{ text: string; children: React.ReactNode }> = ({ text, children }) => (
    <label className="grid gap-1.5">
        <span className="text-[#55555A]">{text}</span>
        {children}
    </label>
);

// Formulir pengumuman. State-nya ada di sini (bukan di induk) supaya mengetik tidak merender ulang Dialog dan merebut fokus.
const AnnouncementForm: React.FC<{ initial: FormState; saving: boolean; error: string | null; onSave: (f: FormState) => void; onClose: () => void }> = ({ initial, saving, error, onSave, onClose }) => {
    const [f, setF] = useState<FormState>(initial);
    const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((prev) => ({ ...prev, [k]: v }));

    return (
        <Dialog label={f.id ? 'Perbarui pengumuman' : 'Terbitkan pengumuman'} onClose={onClose} locked={saving} className="md:!max-w-2xl">
            <DialogHead title={f.id ? 'Perbarui Rilis' : 'Terbitkan Baru'} onClose={onClose} disabled={saving} />
            <form onSubmit={(e) => { e.preventDefault(); onSave(f); }}>
                <div className="grid gap-5 px-5 py-5">
                    <p className="text-[#55555A]">Lengkapi detail informasi untuk publik.</p>
                    <div className="grid gap-5 md:grid-cols-2">
                        <Label text="Judul utama"><input data-autofocus required type="text" value={f.title} onChange={(e) => set('title', e.target.value)} className={boxField} placeholder="Ketik judul pengumuman…" /></Label>
                        <Label text="Subjudul"><input type="text" value={f.subtitle ?? ''} onChange={(e) => set('subtitle', e.target.value)} className={boxField} placeholder="Subjudul (opsional)…" /></Label>
                    </div>
                    <Label text="Ringkasan pendek"><textarea rows={2} value={f.description ?? ''} onChange={(e) => set('description', e.target.value)} className={`${boxField} resize-none`} placeholder="Jelaskan dalam satu atau dua kalimat…" /></Label>
                    <Label text="Konten lengkap"><textarea rows={6} value={f.content ?? ''} onChange={(e) => set('content', e.target.value)} className={`${boxField} resize-y`} placeholder="Tuliskan isi lengkap pengumuman di sini…" /></Label>
                    <div className="grid gap-5 md:grid-cols-2">
                        <Label text="Status rilis">
                            <select value={f.status} onChange={(e) => set('status', e.target.value)} className={boxField}>
                                {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                            </select>
                        </Label>
                        <Label text="Kategori"><input type="text" value={f.category ?? ''} onChange={(e) => set('category', e.target.value)} className={boxField} placeholder="Contoh: Teknis, Kreatif…" /></Label>
                    </div>
                    <Label text="Sorotan fitur (pisahkan dengan koma)"><input type="text" value={f.highlights} onChange={(e) => set('highlights', e.target.value)} className={boxField} placeholder="Efek air, perbaikan tampilan, kecepatan…" /></Label>
                    <div className="flex items-center justify-between gap-4 border border-[#0E0E0F]/25 px-3 py-3">
                        <div>
                            <div className="font-display text-[15px] font-semibold tracking-tight">Tampilkan di situs</div>
                            <div className="text-[#55555A]">Matikan untuk menyimpan sebagai draf.</div>
                        </div>
                        <Switch checked={f.is_active} onChange={(v) => set('is_active', v)} label="Tampilkan di situs" />
                    </div>
                    <FormError message={error} />
                </div>
                <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-[#0E0E0F] bg-[#EDEDEB] px-5 py-4">
                    <MonoButton disabled={saving} onClick={onClose}>Batal</MonoButton>
                    <MonoButton type="submit" variant="ink" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan perubahan'}</MonoButton>
                </div>
            </form>
        </Dialog>
    );
};

export const Announcements = () => {
    const queryClient = useQueryClient();
    // null = tertutup; 'new' = formulir kosong; selain itu = ubah pengumuman tersebut.
    const [editing, setEditing] = useState<null | 'new' | FormState>(null);
    const [toDelete, setToDelete] = useState<AnnouncementRow | null>(null);
    const { notify, node: noticeNode } = useNotice();

    // Query for Announcements
    const { data: announcements = [], isLoading, isError, refetch } = useQuery({
        queryKey: ['announcements'],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('announcements')
                .select('id, title, subtitle, description, date, type, status, color, is_active, content, category, highlights')
                .order('date', { ascending: false });

            if (error) throw error;
            return (data ?? []) as AnnouncementRow[];
        },
    });

    // Mutation for Save/Update
    const saveMutation = useMutation({
        mutationFn: async (payload: Record<string, unknown> & { id?: string }) => {
            if (payload.id) {
                const { error } = await supabase
                    .from('announcements')
                    .update(payload)
                    .eq('id', payload.id);
                if (error) throw error;
            } else {
                const { error } = await supabase
                    .from('announcements')
                    .insert([payload]);
                if (error) throw error;
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['announcements'] });
            setEditing(null);
            notify('Pengumuman tersimpan.');
        },
        onError: (error) => {
            console.error('Error saving announcement:', error);
        }
    });

    // Mutation for Delete
    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            const { error } = await supabase.from('announcements').delete().eq('id', id);
            if (error) throw error;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['announcements'] });
            setToDelete(null);
            notify('Pengumuman dihapus.');
        },
        onError: (error) => {
            console.error('Error deleting:', error);
        }
    });

    const handleSave = (formData: FormState) => {
        const payload = {
            ...formData,
            highlights: typeof formData.highlights === 'string'
                ? formData.highlights.split(',').map((h: string) => h.trim()).filter(Boolean)
                : formData.highlights,
            date: formData.id ? formData.date : new Date().toISOString()
        };
        saveMutation.mutate(payload);
    };

    const handleEdit = (item: AnnouncementRow) => {
        saveMutation.reset();
        setEditing({ ...item, highlights: Array.isArray(item.highlights) ? item.highlights.join(', ') : (item.highlights ?? '') });
    };

    const openNew = () => { saveMutation.reset(); setEditing('new'); };
    const closeForm = useCallback(() => setEditing(null), []);
    const closeDelete = useCallback(() => setToDelete(null), []);

    return (
        <div>
            <AdminHeader
                label="[ Pengumuman ]"
                title={<>Pusat <Em>Pengumuman</Em></>}
                lede="Kelola berita, pembaruan, dan notifikasi platform."
                actions={<MonoButton variant="ink" onClick={openNew}>+ Buat baru</MonoButton>}
            />

            {isLoading ? (
                <LoadingMark label="Memuat pengumuman" />
            ) : isError ? (
                <EmptyState title="Pengumuman belum bisa dimuat" hint="Periksa koneksi lalu coba lagi." action={<MonoButton onClick={() => refetch()}>Coba lagi</MonoButton>} />
            ) : announcements.length === 0 ? (
                <EmptyState title="Belum ada pengumuman" hint="Buat pengumuman pertama untuk ditampilkan di situs." action={<MonoButton variant="ink" onClick={openNew}>+ Buat baru</MonoButton>} />
            ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    {announcements.map((item, index) => (
                        <Rise key={item.id} i={Math.min(index, 8)}>
                            <article className="oc-lift flex h-full flex-col border border-[#0E0E0F] bg-[#EDEDEB]">
                                <div className="flex items-center justify-between gap-3 border-b border-[#0E0E0F] px-4 py-2.5 font-mono text-[11px]">
                                    <span className="truncate">[ {item.category || 'Umum'} ] · {fmtDate(item.date)}</span>
                                    <span className="inline-flex flex-none items-center gap-1.5">
                                        <span aria-hidden className={`h-2 w-2 ${item.is_active ? 'bg-[#0E0E0F]' : 'border border-[#0E0E0F]/50'}`} />
                                        {item.is_active ? 'Tampil' : 'Draf'}
                                    </span>
                                </div>
                                <div className="flex flex-1 flex-col gap-3 p-4">
                                    <div><Tag tone="yellow">{STATUS_LABEL[item.status] ?? item.status}</Tag></div>
                                    <h3 className="font-display text-xl font-bold tracking-tight">{item.title}</h3>
                                    <p className="line-clamp-2 flex-grow text-[15px] leading-relaxed text-[#2B2B2E]">{item.description}</p>
                                    <div className="mt-2 flex gap-2 border-t border-[#0E0E0F]/25 pt-4">
                                        <MonoButton aria-label={`Ubah ${item.title}`} onClick={() => handleEdit(item)}>Ubah</MonoButton>
                                        <MonoButton variant="danger" aria-label={`Hapus ${item.title}`} onClick={() => { deleteMutation.reset(); setToDelete(item); }}>Hapus</MonoButton>
                                    </div>
                                </div>
                            </article>
                        </Rise>
                    ))}
                </div>
            )}

            {editing && (
                <AnnouncementForm
                    key={editing === 'new' ? 'new' : editing.id}
                    initial={editing === 'new' ? EMPTY_FORM : editing}
                    saving={saveMutation.isPending}
                    error={saveMutation.isError ? 'Gagal menyimpan pengumuman. Periksa koneksi lalu coba lagi.' : null}
                    onSave={handleSave}
                    onClose={closeForm}
                />
            )}
            {toDelete && (
                <ConfirmDialog
                    label="Hapus pengumuman"
                    title="Hapus pengumuman?"
                    body={<>“{toDelete.title}” akan dihapus dari situs dan tidak bisa dikembalikan.</>}
                    confirmLabel="Ya, hapus"
                    busyLabel="Menghapus…"
                    busy={deleteMutation.isPending}
                    error={deleteMutation.isError ? 'Gagal menghapus pengumuman. Coba lagi.' : null}
                    onConfirm={() => toDelete.id && deleteMutation.mutate(toDelete.id)}
                    onClose={closeDelete}
                />
            )}
            {noticeNode}
        </div>
    );
};
