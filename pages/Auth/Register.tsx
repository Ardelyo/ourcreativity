import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { authErrorMessage, validateUsername } from '../../lib/authErrors';
import { useLoadingStatus } from '../../components/LoadingTimeoutProvider';
import { useSystemLog } from '../../components/SystemLogProvider';
import { AuthShell, Em, Field, FormError, SubmitButton, inputCls } from '../../components/modern/AuthShell';

export const Register = () => {
    const navigate = useNavigate();
    const { setIsLoading } = useLoadingStatus();
    const { addLog } = useSystemLog();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [username, setUsername] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [needsConfirm, setNeedsConfirm] = useState(false);

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        const name = username.trim();
        const bad = validateUsername(name);
        if (bad) { setError(bad); return; }

        setLoading(true);
        addLog('Mendaftarkan akun baru...', 'process');
        try {
            const { data, error: signUpError } = await supabase.auth.signUp({
                email: email.trim(),
                password,
                options: {
                    data: {
                        username: name,
                        avatar_url: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`,
                    },
                },
            });
            if (signUpError) throw signUpError;

            if (data.session) {
                addLog('Akun berhasil didaftarkan! Selamat bergabung.', 'success');
                navigate('/');
            } else {
                addLog('Pendaftaran berhasil. Silakan verifikasi email Anda.', 'info');
                setNeedsConfirm(true);
            }
        } catch (err) {
            setError(authErrorMessage(err as { message?: string; code?: string }, 'register'));
            addLog('Gagal mendaftar. Silakan coba lagi.', 'error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        setIsLoading(loading);
        return () => setIsLoading(false);
    }, [loading, setIsLoading]);

    return (
        <AuthShell
            label="(Daftar) Gratis"
            title={<>Pajang <Em>karyamu.</Em></>}
            lede="Akun dipakai untuk mengunggah ke Katalog dan punya halaman portofolio sendiri. Karya pertama dari akun baru ditinjau pengurus dulu; setelah akunmu disetujui, karya berikutnya langsung terbit."
            footer={<>Sudah punya akun? <Link to="/login" className="border-b border-[#0E0E0F] pb-0.5 text-[#0E0E0F]">Masuk</Link></>}
        >
            {needsConfirm ? (
                <div role="status" className="grid gap-3 border border-[#0E0E0F] p-5">
                    <b className="font-display text-xl tracking-tight">Cek emailmu.</b>
                    <p className="font-mono text-[11px] leading-relaxed text-[#2B2B2E]">Kami mengirim tautan verifikasi ke {email.trim()}. Setelah diverifikasi, kamu bisa masuk dan mulai mengunggah.</p>
                    <button type="button" onClick={() => navigate('/login')} className="w-fit border-b border-[#0E0E0F] pb-0.5 font-display text-[15px] font-semibold">Ke halaman masuk</button>
                </div>
            ) : (
                <form onSubmit={handleRegister} className="grid gap-5">
                    <FormError message={error} />
                    <Field id="reg-username" label="Username" hint="Huruf kecil, angka, titik, garis bawah. 3 sampai 24 karakter. Menjadi alamat profilmu.">
                        <input id="reg-username" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} className={inputCls} placeholder="nama_pengguna" required minLength={3} maxLength={24} aria-describedby="reg-username-hint" />
                    </Field>
                    <Field id="reg-email" label="Email">
                        <input id="reg-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="nama@email.com" required />
                    </Field>
                    <Field id="reg-password" label="Password" hint="Minimal 6 karakter.">
                        <input id="reg-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} placeholder="••••••••" required minLength={6} aria-describedby="reg-password-hint" />
                    </Field>
                    <SubmitButton loading={loading}>Buat akun</SubmitButton>
                </form>
            )}
        </AuthShell>
    );
};
