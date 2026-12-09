import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { DIVISI_OPTIONS } from '../../lib/works';

export interface EditableWork {
  id: string;
  title: string;
  description: string | null;
  division: string | null;
}

interface Props {
  work: EditableWork;
  onClose: () => void;
  onSaved: () => void;
}

// Ubah judul, deskripsi, dan edisi karya milik sendiri. Nilai divisi memakai id yang sama dengan Studio dan Katalog.
export const EditWorkDialog: React.FC<Props> = ({ work, onClose, onSaved }) => {
  const [title, setTitle] = useState(work.title);
  const [description, setDescription] = useState(work.description ?? '');
  const [division, setDivision] = useState(DIVISI_OPTIONS.some((d) => d.id === work.division) ? (work.division as string) : 'graphics');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !saving && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError(false);
    const { error: err } = await supabase.from('works').update({ title: title.trim(), description: description.trim() || null, division }).eq('id', work.id);
    setSaving(false);
    if (err) setError(true);
    else onSaved();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Edit karya" className="fixed inset-0 z-[95] grid place-items-center bg-[#0E0E0F]/40 p-4" onClick={(e) => e.target === e.currentTarget && !saving && onClose()}>
      <form onSubmit={save} className="grid w-full max-w-md gap-4 border border-[#0E0E0F] bg-[#EDEDEB] p-5 font-mono text-[11px] text-[#0E0E0F]">
        <div className="flex items-baseline justify-between border-b-2 border-[#0E0E0F] pb-2">
          <b className="font-display text-lg tracking-tight">Edit karya</b>
          <button type="button" onClick={onClose} disabled={saving} className="border-b border-[#0E0E0F] pb-0.5">[ Tutup ]</button>
        </div>
        <label className="grid gap-1">
          <span className="text-[#55555A]">Judul</span>
          <input ref={ref} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required className="border border-[#0E0E0F] bg-transparent px-2 py-2" />
        </label>
        <label className="grid gap-1">
          <span className="text-[#55555A]">Deskripsi</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} maxLength={1000} className="resize-none border border-[#0E0E0F] bg-transparent px-2 py-2" />
        </label>
        <label className="grid gap-1">
          <span className="text-[#55555A]">Edisi</span>
          <select value={division} onChange={(e) => setDivision(e.target.value)} className="border border-[#0E0E0F] bg-transparent px-2 py-2">
            {DIVISI_OPTIONS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
        </label>
        <p className="text-[#55555A]">Karya yang sudah ditolak akan ditinjau ulang setelah disimpan.</p>
        {error && <p role="alert" className="text-[#B3261E]">Gagal menyimpan. Coba lagi.</p>}
        <button type="submit" disabled={saving || !title.trim()} className="border border-[#0E0E0F] bg-[#0E0E0F] px-3 py-2 text-[#EDEDEB] disabled:opacity-60">{saving ? 'Menyimpan…' : 'Simpan'}</button>
      </form>
    </div>
  );
};
