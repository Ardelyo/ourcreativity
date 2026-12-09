import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';

export const REPORT_REASONS: { key: string; label: string }[] = [
  { key: 'plagiat', label: 'Plagiat atau bukan karya sendiri' },
  { key: 'hak_cipta', label: 'Melanggar hak cipta' },
  { key: 'tidak_pantas', label: 'Tidak pantas' },
  { key: 'spam', label: 'Spam' },
  { key: 'lainnya', label: 'Lainnya' },
];

interface Props {
  workId: string;
  onClose: () => void;
}

// Dialog laporan karya. Satu orang hanya bisa melapor satu karya sekali (dijaga database).
export const ReportDialog: React.FC<Props> = ({ workId, onClose }) => {
  const [reason, setReason] = useState('plagiat');
  const [detail, setDetail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'dup' | 'error'>('idle');
  const first = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const send = async () => {
    setState('sending');
    const { error } = await supabase.from('work_reports').insert({ work_id: workId, reason, detail: detail.trim() || null });
    if (!error) setState('done');
    else if (error.code === '23505') setState('dup');
    else setState('error');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Laporkan karya"
      className="fixed inset-0 z-[95] grid place-items-center bg-[#0E0E0F]/40 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-md border border-[#0E0E0F] bg-[#EDEDEB] p-5 font-mono text-[11px] text-[#0E0E0F]">
        <div className="flex items-baseline justify-between border-b-2 border-[#0E0E0F] pb-2">
          <b className="font-display text-lg tracking-tight">Laporkan karya</b>
          <button type="button" onClick={onClose} className="border-b border-[#0E0E0F] pb-0.5">[ Tutup ]</button>
        </div>

        {state === 'done' || state === 'dup' ? (
          <p className="mt-4 text-[12px] leading-relaxed" role="status">
            {state === 'done' ? 'Terima kasih. Pengurus akan meninjau laporanmu.' : 'Kamu sudah pernah melaporkan karya ini. Pengurus akan meninjaunya.'}
          </p>
        ) : (
          <div className="mt-4 grid gap-3">
            <label className="grid gap-1">
              <span className="text-[#55555A]">Alasan</span>
              <select ref={first} value={reason} onChange={(e) => setReason(e.target.value)} className="border border-[#0E0E0F] bg-transparent px-2 py-2">
                {REPORT_REASONS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="text-[#55555A]">Keterangan (opsional, maks. 500 huruf)</span>
              <textarea value={detail} onChange={(e) => setDetail(e.target.value.slice(0, 500))} rows={4} className="resize-none border border-[#0E0E0F] bg-transparent px-2 py-2" />
            </label>
            {state === 'error' && <p role="alert" className="text-[#B3261E]">Laporan belum terkirim. Coba lagi sebentar lagi.</p>}
            <button type="button" onClick={send} disabled={state === 'sending'} className="border border-[#0E0E0F] bg-[#0E0E0F] px-3 py-2 text-[#EDEDEB] disabled:opacity-60">
              {state === 'sending' ? 'Mengirim…' : 'Kirim laporan'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
