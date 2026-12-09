import React, { useEffect, useRef, useState } from 'react';
import { checkMediaFile, IMAGE_TYPES, VIDEO_TYPES, MAX_IMAGE_MB, MAX_VIDEO_MB, youtubeIdOf } from '../../lib/studio';

interface Props { file: File | null; onFile: (f: File | null) => void; youtube: string; onYoutube: (v: string) => void; onNotice: (m: string) => void }

// Mode Unggah: foto, video (sampai 50 MB, tanpa kompresi di browser), atau tautan YouTube. Berkas hanya hidup di memori:
// kalau halaman dimuat ulang, pilih lagi.
export const UploadPane: React.FC<Props> = ({ file, onFile, youtube, onYoutube, onNotice }) => {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) { setUrl(null); return; }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const take = (f: File | undefined) => {
    if (!f) return;
    const c = checkMediaFile(f);
    if (!c.ok) { onNotice(c.error ?? 'Berkas tidak didukung.'); return; }
    onFile(f);
    if (youtube) onYoutube('');
  };
  const yt = youtubeIdOf(youtube);
  const isVideo = !!file && file.type.startsWith('video/');

  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col gap-6 overflow-y-auto p-5 md:p-10">
      {file && url ? (
        <div className="oc-pop border border-[#0E0E0F] bg-[#0E0E0F]">
          {isVideo
            ? <video src={url} controls playsInline className="mx-auto max-h-[50svh] w-full bg-black" aria-label="Pratinjau video" />
            : <img src={url} alt="Pratinjau" className="mx-auto max-h-[50svh] w-auto max-w-full object-contain" />}
          <div className="flex items-center justify-between gap-3 bg-[#EDEDEB] px-4 py-2 font-mono text-[11px]">
            <span className="min-w-0 truncate">{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</span>
            <button type="button" onClick={() => onFile(null)} className="oc-sweep shrink-0">[ Ganti ]</button>
          </div>
        </div>
      ) : yt ? (
        <div className="oc-pop border border-[#0E0E0F] bg-black">
          <div className="aspect-video"><iframe title="Pratinjau YouTube" src={`https://www.youtube-nocookie.com/embed/${yt}`} className="h-full w-full border-0" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files?.[0]); }}
          className={`oc-press grid min-h-[260px] place-items-center border-2 border-dashed px-6 py-12 text-center transition-colors ${over ? 'border-[#0E0E0F] bg-[#FFE98A]' : 'border-[#0E0E0F]/40 hover:border-[#0E0E0F] hover:bg-[#E5E5E2]'}`}
          aria-label="Pilih foto atau video"
        >
          <span>
            <span className="block font-display text-3xl font-bold tracking-tight md:text-4xl">Taruh berkas di sini</span>
            <span className="mt-3 block font-mono text-[11px] text-[#55555A]">atau ketuk untuk memilih · foto sampai {MAX_IMAGE_MB} MB · video sampai {MAX_VIDEO_MB} MB</span>
            <span className="mt-1 block font-mono text-[10px] text-[#8A8A8F]">JPG PNG WebP GIF AVIF · MP4 WebM MOV</span>
          </span>
        </button>
      )}
      <input ref={input} type="file" hidden accept={[...IMAGE_TYPES, ...VIDEO_TYPES].join(',')} aria-label="Berkas foto atau video" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; take(f); }} />

      {!file && (
        <div>
          <label htmlFor="yt" className="font-mono text-[11px] text-[#55555A]">(Atau tautan YouTube)</label>
          <input id="yt" value={youtube} onChange={(e) => onYoutube(e.target.value)} inputMode="url" autoComplete="off" placeholder="https://youtu.be/…"
            className="mt-2 w-full border-b-2 border-[#0E0E0F]/40 bg-transparent py-2 font-mono text-[13px] outline-none transition-colors focus:border-[#0E0E0F]" />
          {youtube && !yt && <p role="alert" className="mt-2 font-mono text-[11px] text-[#B3261E]">Tautan ini belum dikenali. Pakai tautan watch, youtu.be, shorts, atau embed.</p>}
        </div>
      )}
    </div>
  );
};
