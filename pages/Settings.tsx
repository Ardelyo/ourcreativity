import { safeHttpUrl } from '../lib/safe-url';
import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../components/AuthProvider';
import { supabase } from '../lib/supabase';
import { Dialog, DialogHead } from '../components/modern/Dialog';
import { Button, Em, LoadingMark, PageHeader, PAGE_X, SectionRule, Tag } from '../components/modern/ui';
import { Field, FormError, SubmitButton, inputCls } from '../components/modern/AuthShell';
import { MonoButton, Switch, TabBar, useNotice, type TabDef } from '../components/admin/ui';

type TabId = 'profile' | 'account' | 'preferences';

const TABS: TabDef<TabId>[] = [
    { key: 'profile', label: '01 Profil' },
    { key: 'account', label: '02 Akun' },
    { key: 'preferences', label: '03 Preferensi' },
];

// Preferensi ini baru tersimpan di perangkat (belum tersambung ke pengiriman email atau status online).
const PREF_KEYS = { email: 'oc-pref-email', online: 'oc-pref-online' } as const;
const readPref = (key: string): boolean => {
    try { return localStorage.getItem(key) !== '0'; } catch { return true; }
};
const writePref = (key: string, on: boolean) => {
    try { localStorage.setItem(key, on ? '1' : '0'); } catch { /* penyimpanan dinonaktifkan: abaikan */ }
};

const PrefRow: React.FC<{ title: string; hint: string; checked: boolean; onChange: (v: boolean) => void }> = ({ title, hint, checked, onChange }) => (
    <div className="flex items-center justify-between gap-6 border-b border-[#0E0E0F]/25 py-5">
        <div className="min-w-0">
            <h3 className="font-display text-lg font-bold tracking-tight">{title}</h3>
            <p className="mt-0.5 max-w-[52ch] text-[14px] leading-relaxed text-[#55555A]">{hint}</p>
        </div>
        <Switch checked={checked} onChange={onChange} label={title} />
    </div>
);

export const Settings = () => {
    const { user, profile, loading, signOut, refreshProfile } = useAuth();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [activeTab, setActiveTab] = useState<TabId>('profile');
    const [isSaving, setIsSaving] = useState(false);
    const [isChangingPassword, setIsChangingPassword] = useState(false);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const { notify, node: noticeNode } = useNotice();

    // Profile State
    const [formData, setFormData] = useState({
        username: '',
        avatar_url: '',
        website: '',
        bio: ''
    });
    const [avatarFile, setAvatarFile] = useState<File | null>(null);
    const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

    // Password State
    const [passwordData, setPasswordData] = useState({
        newPassword: '',
        confirmPassword: ''
    });

    // Preferensi (disimpan di perangkat)
    const [prefEmail, setPrefEmail] = useState(() => readPref(PREF_KEYS.email));
    const [prefOnline, setPrefOnline] = useState(() => readPref(PREF_KEYS.online));

    useEffect(() => {
        if (!loading && !user) {
            navigate('/login');
        } else if (profile) {
            setFormData({
                username: profile.username || '',
                avatar_url: profile.avatar_url || '',
                website: profile.website || '',
                bio: profile.bio || ''
            });
        }
    }, [user, profile, loading, navigate]);

    // Cleanup preview URL
    useEffect(() => {
        return () => {
            if (avatarPreview) URL.revokeObjectURL(avatarPreview);
        };
    }, [avatarPreview]);

    const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setAvatarFile(file);
            const previewUrl = URL.createObjectURL(file);
            setAvatarPreview(previewUrl);
        }
    };

    const uploadAvatar = async (userId: string): Promise<string | null> => {
        if (!avatarFile) return null;

        // Validation: Max 2MB
        if (avatarFile.size > 2 * 1024 * 1024) {
            throw new Error('Ukuran file terlalu besar (maksimal 2 MB)');
        }

        try {
            const fileExt = avatarFile.name.split('.').pop();
            const fileName = `${userId}-${Date.now()}.${fileExt}`;
            const filePath = `${fileName}`;

            const { error: uploadError } = await supabase.storage
                .from('avatars')
                .upload(filePath, avatarFile, {
                    cacheControl: '3600',
                    upsert: false
                });

            if (uploadError) {
                console.error('DEBUG [uploadAvatar]: Supabase Upload Error:', uploadError);
                throw uploadError;
            }

            const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
            return data.publicUrl;
        } catch (error) {
            console.error('DEBUG [uploadAvatar]: Exception caught:', error);
            throw error;
        }
    };

    const handleSaveProfile = async () => {
        if (!user) return;
        setIsSaving(true);

        try {
            let avatarUrl = formData.avatar_url;

            if (avatarFile) {
                const uploadedUrl = await uploadAvatar(user.id);
                if (uploadedUrl) avatarUrl = uploadedUrl;
            }

            const updates = {
                id: user.id,
                username: formData.username,
                avatar_url: avatarUrl,
                website: formData.website ? (safeHttpUrl(formData.website) ?? '') : '',
                bio: formData.bio,
                updated_at: new Date().toISOString(),
            };

            const { error: upsertError } = await supabase
                .from('profiles')
                .upsert(updates);

            if (upsertError) {
                console.error('DEBUG [handleSaveProfile]: Error upserting profile:', upsertError);
                throw upsertError;
            }

            // Force global state refresh
            await refreshProfile();

            // Invalidate React Query cache
            await queryClient.invalidateQueries({ queryKey: ['works'] });
            await queryClient.invalidateQueries({ queryKey: ['profile'] });
            await queryClient.invalidateQueries({ queryKey: ['profile-works'] });
            await queryClient.invalidateQueries({ queryKey: ['profile-likes'] });

            // Update local state if successful
            setFormData(prev => ({ ...prev, avatar_url: avatarUrl }));
            setAvatarPreview(null);
            setAvatarFile(null);

            notify('Profil berhasil diperbarui!');
        } catch (error) {
            console.error('DEBUG [handleSaveProfile]: Caught error in sequence:', error);
            const msg = error instanceof Error ? error.message : (error as { message?: string } | null)?.message;
            notify('Gagal memperbarui profil: ' + (msg || 'kesalahan tidak diketahui'), 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const handlePasswordChange = async () => {
        setPasswordError(null);
        if (passwordData.newPassword !== passwordData.confirmPassword) {
            setPasswordError('Password tidak cocok.');
            return;
        }
        if (passwordData.newPassword.length < 6) {
            setPasswordError('Password minimal 6 karakter.');
            return;
        }

        setIsChangingPassword(true);
        try {
            const { error } = await supabase.auth.updateUser({
                password: passwordData.newPassword
            });

            if (error) throw error;
            notify('Password berhasil diubah!');
            setPasswordData({ newPassword: '', confirmPassword: '' });
        } catch (error) {
            setPasswordError('Gagal mengubah password: ' + (error instanceof Error ? error.message : 'kesalahan tidak diketahui'));
        } finally {
            setIsChangingPassword(false);
        }
    };

    const closeDelete = useCallback(() => setDeleteOpen(false), []);

    if (loading) return <LoadingMark label="Memuat pengaturan" />;
    if (!user) return null;

    const initial = (formData.username || '?').slice(0, 1).toUpperCase();
    const shownAvatar = avatarPreview || formData.avatar_url;

    return (
        <>
            <PageHeader label="(Pengaturan)" title={<>Atur <Em>akunmu</Em></>} lede="Kelola profil dan preferensi akunmu." />

            <section className={`${PAGE_X} grid gap-8 pb-[clamp(56px,8vw,120px)] md:grid-cols-[220px_minmax(0,1fr)] md:gap-14`}>
                <aside className="grid content-start gap-5">
                    <TabBar<TabId> label="Bagian pengaturan" items={TABS} value={activeTab} onChange={setActiveTab} vertical />
                    <div className="hidden gap-3 font-mono text-[11px] md:grid">
                        {profile?.username && <Link to={`/profile/${profile.username}`} className="w-fit border-b border-[#0E0E0F] pb-0.5">Lihat profilmu →</Link>}
                        <button type="button" onClick={() => signOut()} className="oc-touch w-fit border-b border-transparent pb-0.5 text-left text-[#B3261E] hover:border-[#B3261E]">Keluar</button>
                    </div>
                </aside>

                <div className="min-w-0 max-w-[720px]" role="tabpanel" aria-label={TABS.find((t) => t.key === activeTab)?.label}>
                    <div key={activeTab} className="oc-fade-up">
                        {activeTab === 'profile' && (
                            <form
                                className="grid gap-8"
                                onSubmit={(e) => { e.preventDefault(); void handleSaveProfile(); }}
                            >
                                <SectionRule label="[ Edit profil ]" />

                                {/* Foto */}
                                <div className="flex items-center gap-5">
                                    {shownAvatar ? (
                                        <img src={shownAvatar} alt="Foto profil" width={112} height={112} referrerPolicy="no-referrer" className="h-24 w-24 flex-none border border-[#0E0E0F] object-cover md:h-28 md:w-28" />
                                    ) : (
                                        <div aria-hidden className="grid h-24 w-24 flex-none place-content-center border border-[#0E0E0F] bg-[#0E0E0F] font-display text-4xl font-bold text-[#EDEDEB] md:h-28 md:w-28">{initial}</div>
                                    )}
                                    <div className="grid gap-2 font-mono text-[11px]">
                                        <span className="font-display text-xl font-bold tracking-tight">{formData.username || 'Anggota'}</span>
                                        <label className="oc-press oc-touch inline-flex w-fit cursor-pointer items-center border border-[#0E0E0F]/40 px-3 py-1.5 transition-colors hover:border-[#0E0E0F] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#0E0E0F]">
                                            {avatarFile ? 'Ganti foto lain' : 'Ganti foto'}
                                            <input type="file" className="sr-only" accept="image/*" onChange={handleAvatarChange} />
                                        </label>
                                        <span className="text-[#55555A]">{avatarFile ? `${avatarFile.name} · belum disimpan` : 'JPG, GIF, atau PNG. Maksimal 2 MB.'}</span>
                                    </div>
                                </div>

                                <Field id="username" label="Username" hint="Dipakai di tautan profilmu.">
                                    <input id="username" type="text" value={formData.username} onChange={(e) => setFormData(prev => ({ ...prev, username: e.target.value }))} className={inputCls} placeholder="Username unik" autoComplete="username" />
                                </Field>

                                <Field id="bio" label={`Bio · ${formData.bio.length}/200`}>
                                    <textarea id="bio" value={formData.bio} rows={3} onChange={(e) => setFormData(prev => ({ ...prev, bio: e.target.value.slice(0, 200) }))} className={`${inputCls} resize-none leading-snug`} placeholder="Ceritakan sedikit tentang karya dan dirimu…" />
                                </Field>

                                <Field id="website" label="Website / portofolio">
                                    <input id="website" type="url" value={formData.website} onChange={(e) => setFormData(prev => ({ ...prev, website: e.target.value }))} className={inputCls} placeholder="https://portofoliomu.com" autoComplete="url" />
                                </Field>

                                <div className="max-w-sm">
                                    <SubmitButton loading={isSaving}>Simpan Perubahan</SubmitButton>
                                </div>
                            </form>
                        )}

                        {activeTab === 'account' && (
                            <div className="grid gap-10">
                                <div>
                                    <SectionRule label="[ Akun dan keamanan ]" />
                                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border border-[#0E0E0F]/25 p-4">
                                        <div className="min-w-0">
                                            <div className="font-mono text-[11px] text-[#55555A]">Email terdaftar</div>
                                            <div className="mt-1 break-all font-display text-lg font-semibold tracking-tight">{user.email}</div>
                                        </div>
                                        <Tag tone={user.email_confirmed_at ? 'ink' : 'yellow'}>{user.email_confirmed_at ? 'Terverifikasi' : 'Belum diverifikasi'}</Tag>
                                    </div>
                                </div>

                                <form className="grid max-w-md gap-6" onSubmit={(e) => { e.preventDefault(); void handlePasswordChange(); }}>
                                    <SectionRule label="[ Ganti password ]" />
                                    <Field id="new-password" label="Password baru" hint="Minimal 6 karakter.">
                                        <input id="new-password" type="password" autoComplete="new-password" value={passwordData.newPassword} onChange={(e) => setPasswordData(prev => ({ ...prev, newPassword: e.target.value }))} className={inputCls} placeholder="Minimal 6 karakter" />
                                    </Field>
                                    <Field id="confirm-password" label="Konfirmasi password">
                                        <input id="confirm-password" type="password" autoComplete="new-password" value={passwordData.confirmPassword} onChange={(e) => setPasswordData(prev => ({ ...prev, confirmPassword: e.target.value }))} className={inputCls} placeholder="Ulangi password baru" />
                                    </Field>
                                    <FormError message={passwordError} />
                                    <SubmitButton loading={isChangingPassword}>Ubah password</SubmitButton>
                                </form>

                                <div className="grid max-w-xl gap-4">
                                    <div className="border-t-2 border-[#B3261E] pt-3 font-mono text-[11px] text-[#B3261E]">[ Zona bahaya ]</div>
                                    <p className="text-[15px] leading-relaxed text-[#2B2B2E]">Tindakan ini tidak bisa dibatalkan. Menghapus akun akan menghilangkan semua data dan karyamu secara permanen.</p>
                                    <MonoButton variant="danger" className="w-fit" onClick={() => setDeleteOpen(true)}>Hapus akun</MonoButton>
                                </div>
                            </div>
                        )}

                        {activeTab === 'preferences' && (
                            <div>
                                <SectionRule label="[ Preferensi dan notifikasi ]" aside="Disimpan di perangkat ini" />
                                <div className="mt-2">
                                    <PrefRow title="Notifikasi email" hint="Terima kabar tentang status karya dan berita platform." checked={prefEmail} onChange={(v) => { setPrefEmail(v); writePref(PREF_KEYS.email, v); }} />
                                    <PrefRow title="Tampilkan status online" hint="Izinkan anggota lain melihat status aktifmu." checked={prefOnline} onChange={(v) => { setPrefOnline(v); writePref(PREF_KEYS.online, v); }} />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Keluar untuk HP (di desktop ada di kolom kiri) */}
                    <div className="mt-12 border-t border-[#0E0E0F] pt-4 md:hidden">
                        <MonoButton variant="danger" onClick={() => signOut()}>Keluar</MonoButton>
                    </div>
                </div>
            </section>

            {deleteOpen && (
                <Dialog label="Hapus akun" onClose={closeDelete}>
                    <DialogHead title="Hapus akun?" onClose={closeDelete} />
                    <div className="grid gap-4 px-5 py-5">
                        <p className="text-[12px] leading-relaxed">Penghapusan akun belum otomatis. Untuk menghapus akun beserta karyamu secara permanen, hubungi pengurus dan kami akan memprosesnya secara manual.</p>
                        <div className="flex flex-wrap gap-2">
                            <Link to="/kotak-surat" className="oc-press oc-touch inline-flex items-center border border-[#0E0E0F] bg-[#0E0E0F] px-3 py-1.5 text-[#EDEDEB]">Hubungi pengurus</Link>
                            <Button data-autofocus variant="ghost" size="sm" onClick={closeDelete}>Batal</Button>
                        </div>
                    </div>
                </Dialog>
            )}
            {noticeNode}
        </>
    );
};
