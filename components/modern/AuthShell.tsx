import React from 'react';
import { Link } from 'react-router-dom';
import { Em, PAGE_X } from './ui';

interface ShellProps {
  label: string;
  title: React.ReactNode;
  lede: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}

// Kerangka halaman masuk/daftar bertema Katalog: judul besar di kiri, formulir di kanan.
export const AuthShell: React.FC<ShellProps> = ({ label, title, lede, children, footer }) => (
  <section className={`${PAGE_X} grid gap-10 pb-[clamp(48px,8vw,120px)] pt-[clamp(24px,5vw,72px)] md:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)] md:gap-16`}>
    <header>
      <div className="border-t-2 border-[#0E0E0F] pt-3 font-mono text-[11px]">{label}</div>
      <h1 className="mt-4 text-balance font-display text-[clamp(2.8rem,8vw,7.5rem)] font-bold leading-[0.88] tracking-[-0.06em]">{title}</h1>
      <p className="mt-6 max-w-[48ch] text-[clamp(1rem,1.4vw,1.2rem)] leading-relaxed text-[#2B2B2E]">{lede}</p>
    </header>
    <div className="self-end">
      {children}
      <p className="mt-6 font-mono text-[11px] text-[#55555A]">{footer}</p>
      <p className="mt-2 font-mono text-[11px]"><Link to="/" className="border-b border-transparent pb-0.5 hover:border-[#0E0E0F]">← Kembali ke beranda</Link></p>
    </div>
  </section>
);

export const Field: React.FC<{ id: string; label: string; hint?: string; children: React.ReactNode }> = ({ id, label, hint, children }) => (
  <div className="grid gap-1.5">
    <label htmlFor={id} className="font-mono text-[11px] text-[#55555A]">{label}</label>
    {children}
    {hint && <span id={`${id}-hint`} className="font-mono text-[10px] text-[#8A8A8F]">{hint}</span>}
  </div>
);

export const inputCls =
  'w-full border-0 border-b border-[#0E0E0F] bg-transparent px-0 py-2.5 font-display text-lg tracking-tight outline-none placeholder:text-[#8A8A8F] focus:border-b-2';

export const SubmitButton: React.FC<{ loading: boolean; children: React.ReactNode }> = ({ loading, children }) => (
  <button
    type="submit"
    disabled={loading}
    className="mt-2 inline-flex w-full items-center justify-center gap-2 border border-[#0E0E0F] bg-[#0E0E0F] px-5 py-3.5 font-display text-[15px] font-semibold tracking-tight text-[#EDEDEB] transition-colors hover:bg-transparent hover:text-[#0E0E0F] disabled:opacity-60"
  >
    {loading ? 'Memproses…' : children}
  </button>
);

export const FormError: React.FC<{ message: string | null }> = ({ message }) =>
  message ? (
    <div role="alert" className="border border-[#B3261E] bg-[#B3261E]/10 px-3 py-2.5 font-mono text-[11px] text-[#7A1810]">{message}</div>
  ) : null;

export { Em };
