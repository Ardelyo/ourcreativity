import React, { useState } from 'react';
import { divisionsFor, parseTags, type Problem, type StudioDraft } from '../../lib/studio';

interface Props {
  draft: StudioDraft;
  problems: Problem[];
  willBeReviewed: boolean;
  onChange: (patch: Partial<StudioDraft>) => void;
}

const Label: React.FC<{ htmlFor?: string; children: React.ReactNode; aside?: React.ReactNode }> = ({ htmlFor, children, aside }) => (
  <div className="mb-2 flex items-baseline justify-between font-mono text-[10px] text-[#55555A]">
    <label htmlFor={htmlFor}>({children})</label>{aside}
  </div>
);

// Detail karya: edisi, deskripsi, tag, dan daftar kesiapan terbit.
export const DetailsPanel: React.FC<Props> = ({ draft, problems, willBeReviewed, onChange }) => {
  const options = divisionsFor(draft.mode);
  const [tagText, setTagText] = useState('');
  const addTags = (raw: string) => { const next = parseTags([...draft.tags, ...parseTags(raw)].join(',')); onChange({ tags: next }); setTagText(''); };
  const ready = problems.length === 0;

  return (
    <div className="space-y-7 p-5 font-mono text-[11px] text-[#0E0E0F]">
      <section aria-label="Kesiapan">
        <Label aside={<span className={ready ? 'text-[#1E8E5A]' : 'text-[#B3261E]'}>{ready ? 'siap' : `${problems.length} perlu dibenahi`}</span>}>Kesiapan terbit</Label>
        <ul className="space-y-1.5" aria-live="polite">
          {ready
            ? <li className="oc-fade-up flex gap-2"><span aria-hidden>✓</span> Semua siap. Tekan Terbitkan.</li>
            : problems.map((p, i) => <li key={p.field + i} className="oc-fade-up flex gap-2" style={{ ['--i' as string]: i } as React.CSSProperties}><span aria-hidden className="text-[#B3261E]">○</span> {p.message}</li>)}
        </ul>
        <p className="mt-3 border-l-2 border-[#0E0E0F] pl-3 text-[#55555A]">
          {willBeReviewed ? 'Akunmu belum disetujui, jadi karya baru ditinjau pengurus dulu sebelum tampil di Katalog. Kamu tetap bisa melihatnya di profilmu.' : 'Akunmu sudah disetujui. Karya langsung tampil di Katalog.'}
        </p>
      </section>

      <section>
        <Label htmlFor="edisi">Edisi</Label>
        <div id="edisi" role="radiogroup" aria-label="Edisi" className="flex flex-wrap gap-1.5">
          {options.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={draft.division === o.id} onClick={() => onChange({ division: o.id })}
              className={`oc-press oc-touch border px-3 py-1.5 ${draft.division === o.id ? 'border-[#0E0E0F] bg-[#0E0E0F] text-[#EDEDEB]' : 'border-[#0E0E0F]/30 hover:border-[#0E0E0F]'}`}>{o.label}</button>
          ))}
        </div>
      </section>

      <section>
        <Label htmlFor="desc" aside={<span>{draft.description.length}/500</span>}>Cerita singkat</Label>
        <textarea id="desc" value={draft.description} maxLength={500} rows={4} onChange={(e) => onChange({ description: e.target.value })} placeholder="Apa yang membuat karya ini? Proses, ide, alat yang dipakai."
          className="w-full resize-y border border-[#0E0E0F]/30 bg-transparent p-3 text-[12px] leading-relaxed outline-none transition-colors focus:border-[#0E0E0F]" />
      </section>

      <section>
        <Label htmlFor="tag" aside={<span>{draft.tags.length}/8</span>}>Tag</Label>
        <div className="flex flex-wrap gap-1.5">
          {draft.tags.map((t) => (
            <span key={t} className="oc-fade-up inline-flex items-center gap-1 border border-[#0E0E0F]/30 px-2 py-1">#{t}
              <button type="button" aria-label={`Hapus tag ${t}`} onClick={() => onChange({ tags: draft.tags.filter((x) => x !== t) })} className="oc-touch px-1 hover:text-[#B3261E]">✕</button>
            </span>
          ))}
        </div>
        <input id="tag" value={tagText} onChange={(e) => (e.target.value.endsWith(',') ? addTags(e.target.value) : setTagText(e.target.value))}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTags(tagText); } }} onBlur={() => tagText && addTags(tagText)}
          placeholder="ketik lalu Enter" disabled={draft.tags.length >= 8}
          className="mt-2 w-full border-b border-[#0E0E0F]/40 bg-transparent py-2 outline-none transition-colors focus:border-[#0E0E0F] disabled:opacity-40" />
      </section>
    </div>
  );
};
