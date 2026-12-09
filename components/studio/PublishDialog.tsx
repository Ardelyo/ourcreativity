import React from 'react';
import { Dialog, DialogHead } from '../modern/Dialog';
import { Button } from '../modern/ui';
import { MODES, type StudioDraft } from '../../lib/studio';

export type PublishState =
  | { step: 'confirm' }
  | { step: 'working'; percent: number; message: string }
  | { step: 'done'; id: string; pending: boolean }
  | { step: 'error'; message: string };

interface Props { draft: StudioDraft; state: PublishState; edisiLabel: string; willBeReviewed: boolean; onConfirm: () => void; onClose: () => void; onView: () => void; onAnother: () => void }

export const PublishDialog: React.FC<Props> = ({ draft, state, edisiLabel, willBeReviewed, onConfirm, onClose, onView, onAnother }) => {
  const working = state.step === 'working';
  return (
    <Dialog label="Terbitkan karya" onClose={onClose} locked={working || state.step === 'done'}>
      <DialogHead title={state.step === 'done' ? (state.pending ? 'Terkirim' : 'Terbit') : state.step === 'error' ? 'Belum berhasil' : 'Terbitkan karya'} onClose={state.step === 'done' ? undefined : onClose} disabled={working} />
      <div className="space-y-5 p-5">
        {state.step === 'confirm' && (
          <>
            <dl className="space-y-2">
              <div className="flex justify-between gap-4 border-b border-[#0E0E0F]/15 pb-2"><dt className="text-[#55555A]">Judul</dt><dd className="min-w-0 truncate text-right font-display text-[15px] font-semibold">{draft.title}</dd></div>
              <div className="flex justify-between gap-4 border-b border-[#0E0E0F]/15 pb-2"><dt className="text-[#55555A]">Jenis</dt><dd>{MODES.find((m) => m.id === draft.mode)?.label}</dd></div>
              <div className="flex justify-between gap-4 border-b border-[#0E0E0F]/15 pb-2"><dt className="text-[#55555A]">Edisi</dt><dd>{edisiLabel}</dd></div>
            </dl>
            <p className="border-l-2 border-[#0E0E0F] pl-3 text-[#55555A]">{willBeReviewed ? 'Karya akan ditinjau pengurus sebelum tampil di Katalog.' : 'Karya langsung tampil di Katalog.'}</p>
            <div className="flex gap-2"><Button data-autofocus onClick={onConfirm} className="flex-1">Terbitkan sekarang</Button><Button variant="ghost" onClick={onClose}>Kembali</Button></div>
          </>
        )}
        {state.step === 'working' && (
          <div role="status" aria-live="polite">
            <div className="h-1.5 w-full overflow-hidden bg-[#0E0E0F]/15" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.percent)}>
              <div className="h-full bg-[#0E0E0F] transition-[width] duration-500 ease-out" style={{ width: `${state.percent}%` }} />
            </div>
            <p className="mt-3 flex justify-between"><span className="oc-pulse">{state.message}</span><span>{Math.round(state.percent)}%</span></p>
            <p className="mt-2 text-[10px] text-[#55555A]">Jangan tutup halaman ini.</p>
          </div>
        )}
        {state.step === 'done' && (
          <>
            <p className="oc-fade-up font-display text-2xl font-bold leading-tight tracking-tight">{state.pending ? 'Karyamu sudah masuk antrean.' : 'Karyamu sudah tayang.'}</p>
            <p className="text-[#55555A]">{state.pending ? 'Pengurus akan meninjaunya. Sementara itu hanya kamu yang bisa melihatnya, lewat profil dan tautan karya.' : 'Bagikan tautannya ke teman dan komunitas.'}</p>
            <div className="flex gap-2"><Button data-autofocus onClick={onView} className="flex-1">Lihat karya</Button><Button variant="ghost" onClick={onAnother}>Karya baru</Button></div>
          </>
        )}
        {state.step === 'error' && (
          <>
            <p role="alert" className="border-l-2 border-[#B3261E] pl-3 text-[12px] text-[#B3261E]">{state.message}</p>
            <p className="text-[#55555A]">Draf aman. Tidak ada yang hilang.</p>
            <div className="flex gap-2"><Button data-autofocus onClick={onConfirm} className="flex-1">Coba lagi</Button><Button variant="ghost" onClick={onClose}>Kembali ke Studio</Button></div>
          </>
        )}
      </div>
    </Dialog>
  );
};
