import React, { useEffect, useRef } from 'react';

interface DialogProps {
  label: string;
  onClose: () => void;
  /** Cegah penutupan lewat Esc dan klik latar (mis. saat menyimpan). */
  locked?: boolean;
  /** 'center' di desktop; di HP selalu lembar dari bawah. */
  children: React.ReactNode;
  className?: string;
  role?: 'dialog' | 'alertdialog';
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

// Dialog bersama bertema Katalog: latar memudar, kotak muncul halus (lembar bawah di HP), Esc menutup,
// fokus terkunci di dalam dan kembali ke pemicu saat ditutup.
export const Dialog: React.FC<DialogProps> = ({ label, onClose, locked, children, className = '', role = 'dialog' }) => {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>('[data-autofocus]') ?? box.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) { e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab' || !box.current) return;
      const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (!items.length) return;
      const a = items[0], z = items[items.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [onClose, locked]);

  return (
    <div
      className="oc-scrim fixed inset-0 z-[95] grid items-end bg-[#0E0E0F]/45 backdrop-blur-[2px] md:place-items-center md:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !locked) onClose(); }}
    >
      <div
        ref={box}
        role={role}
        aria-modal="true"
        aria-label={label}
        className={`oc-sheet md:oc-pop max-h-[92svh] w-full overflow-auto border border-[#0E0E0F] bg-[#EDEDEB] font-mono text-[11px] text-[#0E0E0F] md:max-w-md ${className}`}
      >
        {children}
      </div>
    </div>
  );
};

export const DialogHead: React.FC<{ title: string; onClose?: () => void; disabled?: boolean }> = ({ title, onClose, disabled }) => (
  <div className="flex items-baseline justify-between border-b-2 border-[#0E0E0F] px-5 pb-2 pt-5">
    <b className="font-display text-lg tracking-tight">{title}</b>
    {onClose && <button type="button" onClick={onClose} disabled={disabled} className="oc-touch border-b border-[#0E0E0F] pb-0.5">[ Tutup ]</button>}
  </div>
);
