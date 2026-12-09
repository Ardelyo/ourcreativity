import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Dialog, DialogHead } from '../modern/Dialog';

// Primitif tampilan area Pengurus dan Pengaturan anggota, turunan sistem desain "Katalog":
// kertas #EDEDEB, tinta #0E0E0F, sudut siku, label mono dalam [ kurung ], garis tinta 1px/2px.

/* ------------------------------------------------------------------ Kepala halaman */
export const AdminHeader: React.FC<{ label: string; title: React.ReactNode; lede?: React.ReactNode; actions?: React.ReactNode }> = ({ label, title, lede, actions }) => (
  <header className="oc-fade-up mb-8 md:mb-10">
    <div className="border-t-2 border-[#0E0E0F] pt-3 font-mono text-[11px]">{label}</div>
    <div className="mt-4 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <h1 className="text-balance font-display text-[clamp(2.1rem,5vw,4rem)] font-bold leading-[0.92] tracking-[-0.055em]">{title}</h1>
        {lede && <p className="mt-3 max-w-[56ch] text-[15px] leading-relaxed text-[#2B2B2E]">{lede}</p>}
      </div>
      {actions && <div className="flex-none">{actions}</div>}
    </div>
  </header>
);

/* ------------------------------------------------------------------ Tombol mono kecil */
export type MonoVariant = 'ink' | 'ghost' | 'danger' | 'dangerSolid' | 'yellow';
const MONO: Record<MonoVariant, string> = {
  ink: 'border-[#0E0E0F] bg-[#0E0E0F] text-[#EDEDEB] hover:bg-[#EDEDEB] hover:text-[#0E0E0F]',
  ghost: 'border-[#0E0E0F]/40 text-[#0E0E0F] hover:border-[#0E0E0F]',
  danger: 'border-[#B3261E]/60 text-[#B3261E] hover:border-[#B3261E] hover:bg-[#B3261E] hover:text-[#EDEDEB]',
  dangerSolid: 'border-[#B3261E] bg-[#B3261E] text-[#EDEDEB] hover:bg-[#8E1D17]',
  yellow: 'border-[#0E0E0F] bg-[#FFE98A] text-[#0E0E0F] hover:bg-[#FFDF55]',
};
export const monoBtn = (variant: MonoVariant = 'ghost', extra = ''): string =>
  `oc-press oc-touch inline-flex items-center justify-center gap-1.5 border px-3 py-1.5 font-mono text-[11px] disabled:pointer-events-none disabled:opacity-50 ${MONO[variant]} ${extra}`;

export const MonoButton = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: MonoVariant }>(
  ({ variant = 'ghost', className = '', type = 'button', ...rest }, ref) => <button ref={ref} type={type} {...rest} className={monoBtn(variant, className)} />,
);
MonoButton.displayName = 'MonoButton';

export const MonoLink: React.FC<{ to: string; children: React.ReactNode; variant?: MonoVariant; className?: string; newTab?: boolean; title?: string; ariaLabel?: string }> = ({ to, children, variant = 'ghost', className = '', newTab, title, ariaLabel }) => (
  <Link to={to} title={title} aria-label={ariaLabel} {...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className={monoBtn(variant, className)}>{children}</Link>
);

/* ------------------------------------------------------------------ Isian bergaris kotak (untuk formulir padat di dialog) */
export const boxField =
  'w-full border border-[#0E0E0F]/40 bg-transparent px-3 py-2.5 font-display text-[15px] tracking-tight text-[#0E0E0F] outline-none placeholder:text-[#8A8A8F] focus:border-[#0E0E0F] focus:shadow-[inset_0_0_0_1px_#0E0E0F]';

/* ------------------------------------------------------------------ Tab / filter */
export interface TabDef<K extends string> { key: K; label: string; n?: number }

interface TabBarProps<K extends string> {
  items: TabDef<K>[];
  value: K;
  onChange: (k: K) => void;
  label: string;
  /** 'tabs' memakai role tab; 'filter' memakai tombol bertekanan. */
  kind?: 'tabs' | 'filter';
  /** Berderet ke bawah mulai layar md (menu samping). */
  vertical?: boolean;
}

export function TabBar<K extends string>({ items, value, onChange, label, kind = 'tabs', vertical }: TabBarProps<K>) {
  return (
    <div
      role={kind === 'tabs' ? 'tablist' : 'group'}
      aria-label={label}
      aria-orientation={kind === 'tabs' && vertical ? 'vertical' : undefined}
      className={`no-scrollbar flex max-w-full overflow-x-auto border border-[#0E0E0F] ${vertical ? 'md:flex-col md:overflow-visible' : ''}`}
    >
      {items.map((t) => {
        const on = value === t.key;
        const a11y = kind === 'tabs' ? { role: 'tab' as const, 'aria-selected': on } : { 'aria-pressed': on };
        return (
          <button
            key={t.key}
            type="button"
            {...a11y}
            onClick={() => onChange(t.key)}
            className={`oc-touch whitespace-nowrap px-4 py-2.5 text-left font-mono text-[11px] transition-colors duration-300 ${vertical ? 'md:border-b md:border-[#0E0E0F]/25 md:last:border-b-0' : ''} ${on ? 'bg-[#0E0E0F] text-[#EDEDEB]' : 'text-[#0E0E0F] hover:bg-[#0E0E0F]/[0.06]'}`}
          >
            {t.label}
            {t.n ? <span className={`ml-2 px-1.5 py-0.5 text-[10px] ${on ? 'bg-[#FFE98A] text-[#0E0E0F]' : 'bg-[#0E0E0F] text-[#EDEDEB]'}`}>{t.n}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ Sakelar */
export const Switch: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string; tone?: 'yellow' | 'danger' }> = ({ checked, onChange, label, tone = 'yellow' }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`oc-press oc-touch relative h-7 w-[52px] flex-none border border-[#0E0E0F] transition-colors duration-300 ${checked ? (tone === 'danger' ? 'bg-[#B3261E]' : 'bg-[#FFE98A]') : 'bg-transparent'}`}
  >
    <span
      aria-hidden
      className={`absolute left-[3px] top-[3px] h-5 w-5 transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${checked ? (tone === 'danger' ? 'bg-[#EDEDEB]' : 'bg-[#0E0E0F]') : 'bg-[#8A8A8F]'}`}
      style={{ transform: checked ? 'translateX(24px)' : 'translateX(0)' }}
    />
  </button>
);

/* ------------------------------------------------------------------ Paginasi */
export const Pager: React.FC<{ page: number; totalPages: number; hasMore: boolean; onPageChange: (p: number) => void; loading?: boolean }> = ({ page, totalPages, hasMore, onPageChange, loading }) => (
  <nav aria-label="Halaman" className="mt-8 flex items-center justify-between gap-3 border-t border-[#0E0E0F] pt-4 font-mono text-[11px]">
    <span aria-live="polite">Halaman {page}{totalPages > 0 ? ` dari ${totalPages}` : ''}</span>
    <div className="flex gap-2">
      <MonoButton disabled={page === 1 || loading} onClick={() => onPageChange(page - 1)}>← Sebelumnya</MonoButton>
      <MonoButton disabled={!hasMore || loading} onClick={() => onPageChange(page + 1)}>{loading ? 'Memuat…' : 'Berikutnya →'}</MonoButton>
    </div>
  </nav>
);

/* ------------------------------------------------------------------ Pemberitahuan singkat (pengganti alert/toast gelap) */
export type NoticeTone = 'ok' | 'error';

export function useNotice() {
  const [n, setN] = useState<{ msg: string; tone: NoticeTone; id: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const notify = useCallback((msg: string, tone: NoticeTone = 'ok') => {
    window.clearTimeout(timer.current);
    setN({ msg, tone, id: Date.now() });
    timer.current = window.setTimeout(() => setN(null), 4500);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const node = (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[90] flex justify-center px-4">
      {n && (
        <div
          key={n.id}
          role={n.tone === 'error' ? 'alert' : 'status'}
          className={`oc-fade-up pointer-events-auto flex max-w-[min(92vw,460px)] items-start gap-3 border px-4 py-3 font-mono text-[11px] leading-relaxed ${n.tone === 'error' ? 'border-[#B3261E] bg-[#EDEDEB] text-[#7A1810]' : 'border-[#0E0E0F] bg-[#FFE98A] text-[#0E0E0F]'}`}
        >
          <span className="flex-1">{n.msg}</span>
          <button type="button" aria-label="Tutup pemberitahuan" onClick={() => setN(null)} className="oc-touch -my-1 border-b border-current pb-0.5">[ x ]</button>
        </div>
      )}
    </div>
  );
  return { notify, node };
}

/* ------------------------------------------------------------------ Angka naik pelan */
export const CountUp: React.FC<{ value: number }> = ({ value }) => {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (value === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const D = 900;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / D);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{n.toLocaleString('id-ID')}</>;
};

/* ------------------------------------------------------------------ Avatar kotak (inisial bila tanpa foto) */
export const Avatar: React.FC<{ url?: string | null; name?: string | null; size?: number }> = ({ url, name, size = 40 }) =>
  url ? (
    <img src={url} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" className="flex-none border border-[#0E0E0F] object-cover" style={{ width: size, height: size }} />
  ) : (
    <div aria-hidden className="grid flex-none place-content-center border border-[#0E0E0F] bg-[#0E0E0F] font-display font-bold text-[#EDEDEB]" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {(name ?? '?').slice(0, 1).toUpperCase()}
    </div>
  );

/* ------------------------------------------------------------------ Dialog konfirmasi bersama */
interface ConfirmProps {
  label: string;
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  busyLabel?: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  /** Wajib stabil (useCallback): Dialog memasang ulang fokus tiap kali fungsi ini berganti. */
  onClose: () => void;
}

export const ConfirmDialog: React.FC<ConfirmProps> = ({ label, title, body, confirmLabel, busyLabel = 'Memproses…', busy, error, onConfirm, onClose }) => (
  <Dialog label={label} onClose={onClose} locked={busy}>
    <DialogHead title={title} onClose={onClose} disabled={busy} />
    <div className="grid gap-4 px-5 py-5">
      <p className="text-[12px] leading-relaxed">{body}</p>
      {error && <p role="alert" className="text-[#B3261E]">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <MonoButton variant="dangerSolid" disabled={busy} onClick={onConfirm}>{busy ? busyLabel : confirmLabel}</MonoButton>
        <MonoButton data-autofocus disabled={busy} onClick={onClose}>Batal</MonoButton>
      </div>
    </div>
  </Dialog>
);

/* ------------------------------------------------------------------ Bantu */
export const fmtDate = (iso: string | null | undefined): string => (iso ? new Date(iso).toLocaleDateString('id-ID') : '-');
