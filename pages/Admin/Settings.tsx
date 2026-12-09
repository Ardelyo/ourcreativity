import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { Em, LoadingMark, Rise, SectionRule, Tag } from '../../components/modern/ui';
import { Field, FormError, inputCls } from '../../components/modern/AuthShell';
import { AdminHeader, MonoButton, Switch, useNotice } from '../../components/admin/ui';

interface Config {
    site_name: string;
    tagline: string;
    maintenance_mode: boolean;
    registration_open: boolean;
    auto_approve_works: boolean;
    allow_comments: boolean;
}

const DEFAULTS: Config = {
    site_name: 'OurCreativity',
    tagline: 'Platform Kreativitas Visual',
    maintenance_mode: false,
    registration_open: true,
    auto_approve_works: false,
    allow_comments: true
};

interface ToggleRowProps {
    title: string;
    hint: string;
    checked: boolean;
    onChange: (v: boolean) => void;
    tone?: 'yellow' | 'danger';
    warn?: string;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ title, hint, checked, onChange, tone, warn }) => (
    <div className="flex items-center justify-between gap-6 border-b border-[#0E0E0F]/25 py-5">
        <div className="min-w-0">
            <h3 className="font-display text-lg font-bold tracking-tight">{title}</h3>
            <p className="mt-0.5 max-w-[56ch] text-[14px] leading-relaxed text-[#55555A]">{hint}</p>
            {warn && checked && <p className="mt-2"><Tag tone="danger">{warn}</Tag></p>}
        </div>
        <Switch checked={checked} onChange={onChange} label={title} tone={tone} />
    </div>
);

export const Settings = () => {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [config, setConfig] = useState<Config>(DEFAULTS);
    const saved = useRef<string>(JSON.stringify(DEFAULTS));
    const { notify, node: noticeNode } = useNotice();

    // We merge multiple setting keys into one UI for simplicity
    const fetchSettings = async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const { data, error } = await supabase
                .from('platform_settings')
                .select('key, value');

            if (error) throw error;

            if (data) {
                const siteConfig = data.find(item => item.key === 'site_config')?.value || {};
                const features = data.find(item => item.key === 'features')?.value || {};

                const next = { ...DEFAULTS, ...siteConfig, ...features } as Config;
                saved.current = JSON.stringify(next);
                setConfig(next);
            }
        } catch (error) {
            console.error('Error fetching settings:', error);
            // Fallback to defaults is handled by initial state
            setLoadError('Pengaturan belum bisa dimuat. Yang tampil adalah nilai bawaan, jadi jangan simpan sebelum berhasil dimuat.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSettings();
    }, []);

    const handleChange = <K extends keyof Config>(key: K, value: Config[K]) => {
        setConfig(prev => ({ ...prev, [key]: value }));
    };

    const dirty = JSON.stringify(config) !== saved.current;

    const handleSave = async () => {
        setSaving(true);
        try {
            // Split back into categories
            const siteConfig = {
                site_name: config.site_name,
                tagline: config.tagline,
                maintenance_mode: config.maintenance_mode
            };

            const features = {
                registration_open: config.registration_open,
                auto_approve_works: config.auto_approve_works,
                allow_comments: config.allow_comments
            };

            const { error: err1 } = await supabase
                .from('platform_settings')
                .upsert({ key: 'site_config', value: siteConfig });

            const { error: err2 } = await supabase
                .from('platform_settings')
                .upsert({ key: 'features', value: features });

            if (err1 || err2) throw new Error('Gagal menyimpan pengaturan');

            saved.current = JSON.stringify(config);
            notify('Pengaturan berhasil disimpan.');
        } catch (error) {
            console.error('Error saving:', error);
            notify('Gagal menyimpan pengaturan. Coba lagi.', 'error');
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <LoadingMark label="Membaca konfigurasi" />;

    return (
        <div className="max-w-4xl">
            <AdminHeader
                label="[ Pengaturan ]"
                title={<>Pengaturan <Em>Sistem</Em></>}
                lede="Konfigurasi perilaku global dan fitur platform."
                actions={
                    <div className="flex items-center gap-3">
                        {dirty && <span className="oc-pulse font-mono text-[11px] text-[#55555A]">Belum disimpan</span>}
                        <MonoButton variant="ink" onClick={handleSave} disabled={saving || !dirty}>{saving ? 'Menyimpan…' : 'Simpan perubahan'}</MonoButton>
                    </div>
                }
            />

            {loadError && <div className="mb-6"><FormError message={loadError} /></div>}

            <div className="grid gap-12">
                <Rise i={1}>
                    <SectionRule label="[ Identitas situs ]" />
                    <div className="mt-6 grid gap-8 md:grid-cols-2 md:gap-10">
                        <Field id="site_name" label="Nama platform">
                            <input id="site_name" type="text" value={config.site_name} onChange={(e) => handleChange('site_name', e.target.value)} className={inputCls} placeholder="Masukkan nama situs…" />
                        </Field>
                        <Field id="tagline" label="Tagline utama">
                            <input id="tagline" type="text" value={config.tagline} onChange={(e) => handleChange('tagline', e.target.value)} className={inputCls} placeholder="Slogan atau deskripsi singkat…" />
                        </Field>
                    </div>
                </Rise>

                <Rise i={2}>
                    <SectionRule label="[ Fitur dan keamanan ]" />
                    <div className="mt-2">
                        <ToggleRow title="Pendaftaran Terbuka" hint="Izinkan member baru untuk bergabung secara otomatis." checked={config.registration_open} onChange={(v) => handleChange('registration_open', v)} />
                        <ToggleRow title="Persetujuan Otomatis" hint="Karya langsung tampil tanpa melewati moderasi (kurang aman)." checked={config.auto_approve_works} onChange={(v) => handleChange('auto_approve_works', v)} tone="danger" warn="Moderasi dilewati" />
                        <ToggleRow title="Mode Pemeliharaan" hint="Kunci akses situs untuk publik selama perbaikan sistem." checked={config.maintenance_mode} onChange={(v) => handleChange('maintenance_mode', v)} tone="danger" warn="Situs terkunci setelah disimpan" />
                    </div>
                </Rise>
            </div>
            {noticeNode}
        </div>
    );
};
