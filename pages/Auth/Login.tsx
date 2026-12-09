import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { authErrorMessage } from '../../lib/authErrors';
import { useLoadingStatus } from '../../components/LoadingTimeoutProvider';
import { useSystemLog } from '../../components/SystemLogProvider';
import { AuthShell, Em, Field, FormError, SubmitButton, inputCls } from '../../components/modern/AuthShell';

export const Login = () => {
    const navigate = useNavigate();
    const { setIsLoading } = useLoadingStatus();
    const { addLog } = useSystemLog();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        addLog('Mencoba masuk...', 'process');
        try {
            const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
            if (signInError) throw signInError;
            addLog('Berhasil masuk! Selamat datang kembali.', 'success');
            navigate('/');
        } catch (err) {
            setError(authErrorMessage(err as { message?: string; code?: string }, 'login'));
            addLog('Gagal masuk. Periksa kembali akun Anda.', 'error');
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
            label="(Masuk) Untuk anggota"
            title={<>Selamat <Em>datang kembali.</Em></>}
            lede="Masuk untuk mengunggah karya ke Katalog dan mengelola halaman portofoliomu."
            footer={<>Belum punya akun? <Link to="/register" className="border-b border-[#0E0E0F] pb-0.5 text-[#0E0E0F]">Daftar di sini</Link></>}
        >
            <form onSubmit={handleLogin} className="grid gap-5" noValidate={false}>
                <FormError message={error} />
                <Field id="login-email" label="Email">
                    <input id="login-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="nama@email.com" required />
                </Field>
                <Field id="login-password" label="Password">
                    <input id="login-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} placeholder="••••••••" required />
                </Field>
                <SubmitButton loading={loading}>Masuk</SubmitButton>
            </form>
        </AuthShell>
    );
};
