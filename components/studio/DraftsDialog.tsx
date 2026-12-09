import React from 'react';
import { Dialog, DialogHead } from '../modern/Dialog';
import { Button, Tag } from '../modern/ui';
import { MODES, relativeTime, type StudioDraft } from '../../lib/studio';

interface Props { drafts: StudioDraft[]; currentId: string; onOpen: (d: StudioDraft) => void; onDelete: (id: string) => void; onNew: () => void; onClose: () => void }

export const DraftsDialog: React.FC<Props> = ({ drafts, currentId, onOpen, onDelete, onNew, onClose }) => (
  <Dialog label="Draf" onClose={onClose} className="md:max-w-lg">
    <DialogHead title="Drafmu" onClose={onClose} />
    <div className="p-5">
      {drafts.length === 0 ? (
        <p className="py-6 text-center text-[#55555A]">Belum ada draf. Mulai menulis, draf tersimpan otomatis di perangkat ini.</p>
      ) : (
        <ul className="divide-y divide-[#0E0E0F]/15">
          {drafts.map((d, i) => (
            <li key={d.id} className="oc-fade-up flex items-center gap-3 py-3" style={{ ['--i' as string]: Math.min(i, 8) } as React.CSSProperties}>
              <button type="button" onClick={() => onOpen(d)} className="min-w-0 flex-1 text-left">
                <span className="block truncate font-display text-[15px] font-semibold">{d.title || 'Tanpa judul'}</span>
                <span className="mt-1 flex items-center gap-2 text-[10px] text-[#55555A]"><Tag tone={d.id === currentId ? 'yellow' : 'quiet'}>{MODES.find((m) => m.id === d.mode)?.label}</Tag>{relativeTime(d.updatedAt)}{d.id === currentId && ' · dibuka'}</span>
              </button>
              <button type="button" onClick={() => onDelete(d.id)} aria-label={`Hapus draf ${d.title || 'tanpa judul'}`} className="oc-touch px-2 text-[#55555A] hover:text-[#B3261E]">[ Hapus ]</button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5"><Button onClick={onNew} className="w-full">Draf baru</Button></div>
    </div>
  </Dialog>
);
