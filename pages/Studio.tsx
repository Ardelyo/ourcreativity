import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../components/AuthProvider';
import { Button, LoadingMark } from '../components/modern/ui';
import { DetailsPanel } from '../components/studio/DetailsPanel';
import { DraftsDialog } from '../components/studio/DraftsDialog';
import { PublishDialog, type PublishState } from '../components/studio/PublishDialog';
import { UploadPane } from '../components/studio/UploadPane';
import type { CanvasHandle } from '../components/studio/CanvasEditor';
import { Dialog, DialogHead } from '../components/modern/Dialog';
import { publishWork } from '../lib/publishWork';
import {
  MODES, countObjects, divisionsFor, isBlank, loadDrafts, newDraft, problemsOf, relativeTime, saveDrafts, upsertDraft,
  type StudioDraft, type StudioMode,
} from '../lib/studio';

// Editor berat dimuat saat dibutuhkan: Tulis (TipTap), Kode (CodeMirror), Kanvas (Fabric).
const WriteEditor = React.lazy(() => import('../components/studio/WriteEditor').then((m) => ({ default: m.WriteEditor })));
const CodeWorkbench = React.lazy(() => import('../components/studio/CodeWorkbench').then((m) => ({ default: m.CodeWorkbench })));
const CanvasEditor = React.lazy(() => import('../components/studio/CanvasEditor').then((m) => ({ default: m.CanvasEditor })));

const ModeIcon: Record<StudioMode, string> = { tulis: 'Aa', kode: '</>', kanvas: '◧', unggah: '↑' };

export const Studio = () => {
  const { user, profile, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [drafts, setDrafts] = useState<StudioDraft[]>([]);
  const [draft, setDraft] = useState<StudioDraft | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'full'>('idle');
  const [showDetails, setShowDetails] = useState(false);
  const [showDrafts, setShowDrafts] = useState(false);
  const [publish, setPublish] = useState<PublishState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [titleError, setTitleError] = useState(false);
  const dirty = useRef(false);
  const canvas = useRef<CanvasHandle>(null);
  const draftsRef = useRef(drafts); draftsRef.current = drafts;

  // ---------------------------------------------------------------- masuk dan memuat draf
  useEffect(() => { if (!authLoading && !user) navigate('/login'); }, [authLoading, user, navigate]);
  useEffect(() => {
    const list = loadDrafts(localStorage);
    setDrafts(list);
    setDraft(list[0] ?? newDraft('tulis'));
  }, []);

  const say = useCallback((m: string) => setNotice(m), []);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(null), 5000); return () => clearTimeout(t); }, [notice]);

  // ---------------------------------------------------------------- ubah draf + simpan otomatis
  const patch = useCallback((p: Partial<StudioDraft>) => {
    dirty.current = true;
    setDraft((d) => (d ? { ...d, ...p, updatedAt: new Date().toISOString() } : d));
    if (p.title !== undefined) setTitleError(false);
  }, []);

  const persist = useCallback((d: StudioDraft) => {
    const next = upsertDraft(draftsRef.current, d);
    const ok = saveDrafts(localStorage, next);
    setDrafts(next.filter((x) => !isBlank(x) || x.id === d.id));
    setSaveState(ok ? 'saved' : 'full');
    if (!ok) say('Penyimpanan perangkat penuh, draf ini belum tersimpan. Kurangi gambar di kanvas atau hapus draf lama.');
    dirty.current = false;
  }, [say]);

  useEffect(() => {
    if (!draft || !dirty.current) return;
    setSaveState('saving');
    const t = setTimeout(() => persist(draft), 1200);
    return () => clearTimeout(t);
  }, [draft, persist]);

  // Peringatan sebelum menutup bila ada perubahan belum tersimpan atau berkas yang akan hilang.
  useEffect(() => {
    const on = (e: BeforeUnloadEvent) => { if (dirty.current || file) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', on);
    return () => window.removeEventListener('beforeunload', on);
  }, [file]);

  // Ctrl/Cmd + S menyimpan draf sekarang.
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (draft) persist(draft); } };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [draft, persist]);

  // ---------------------------------------------------------------- mode, draf, kesiapan
  const setMode = (m: StudioMode) => {
    if (!draft || m === draft.mode) return;
    const allowed = divisionsFor(m).map((d) => d.id);
    patch({ mode: m, division: allowed.includes(draft.division) ? draft.division : MODES.find((x) => x.id === m)!.division });
  };

  const open = (d: StudioDraft) => { setDraft(d); setFile(null); setShowDrafts(false); dirty.current = false; setSaveState('idle'); };
  const startNew = (mode: StudioMode = 'tulis') => { if (draft && !isBlank(draft)) persist(draft); open(newDraft(mode)); };
  const removeDraft = (id: string) => {
    const next = drafts.filter((d) => d.id !== id);
    setDrafts(next); saveDrafts(localStorage, next);
    if (draft?.id === id) open(next[0] ?? newDraft('tulis'));
  };

  const problems = useMemo(() => (draft ? problemsOf(draft, { hasMedia: !!file, canvasObjects: countObjects(draft.pages) }) : []), [draft, file]);
  const willBeReviewed = profile ? !profile.is_approved : true;
  const edisiLabel = draft ? divisionsFor(draft.mode).find((d) => d.id === draft.division)?.label ?? draft.division : '';

  // ---------------------------------------------------------------- terbitkan
  const askPublish = () => {
    if (!draft) return;
    if (problems.length) {
      const first = problems[0];
      if (first.field === 'title') { setTitleError(true); document.getElementById('studio-title')?.focus(); }
      else if (!window.matchMedia('(min-width: 1024px)').matches) setShowDetails(true); // di layar lebar, panel Detail sudah terlihat
      say(first.message);
      return;
    }
    setPublish({ step: 'confirm' });
  };

  const doPublish = async () => {
    if (!draft || !user) return;
    setPublish({ step: 'working', percent: 3, message: 'Menyiapkan…' });
    try {
      const pages = draft.mode === 'kanvas' ? await canvas.current?.exportPages() : undefined;
      if (draft.mode === 'kanvas' && !pages?.length) throw new Error('Kanvas belum siap. Tunggu sebentar lalu coba lagi.');
      const res = await publishWork(draft, { file: draft.mode === 'unggah' ? file ?? undefined : undefined, pages }, {
        userId: user.id, username: profile?.username || 'anonim', role: profile?.role || 'member',
        onProgress: (percent, message) => setPublish({ step: 'working', percent, message }),
      });
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['works'] }), queryClient.invalidateQueries({ queryKey: ['public-works'] })]);
      const next = drafts.filter((d) => d.id !== draft.id);
      setDrafts(next); saveDrafts(localStorage, next); dirty.current = false;
      setPublish({ step: 'done', id: res.id, pending: res.status === 'pending' });
    } catch (e) {
      setPublish({ step: 'error', message: e instanceof Error ? e.message : 'Terjadi kesalahan. Coba lagi.' });
    }
  };

  if (authLoading || !draft) return <div className="grid h-[100svh] place-items-center bg-[#EDEDEB]"><LoadingMark label="Membuka Studio" /></div>;
  if (!user) return null;

  const status = saveState === 'saving' ? 'Menyimpan…' : saveState === 'saved' ? `Tersimpan · ${relativeTime(draft.updatedAt)}` : saveState === 'full' ? 'Gagal menyimpan' : isBlank(draft) ? 'Draf baru' : `Draf · ${relativeTime(draft.updatedAt)}`;
  const fallback = <div className="grid h-full place-items-center"><LoadingMark label="Memuat editor" /></div>;

  return (
    <div className="flex h-[100svh] flex-col overflow-hidden bg-[#EDEDEB] font-sans text-[#0E0E0F]">
      {/* Bilah atas */}
      <header className="flex h-[53px] shrink-0 items-center gap-3 border-b border-[#0E0E0F] px-3 md:px-5">
        <Link to="/karya" className="oc-sweep shrink-0 font-mono text-[11px]" aria-label="Kembali ke Katalog">← <span className="hidden sm:inline">Katalog</span></Link>
        <span className="hidden h-5 w-px bg-[#0E0E0F]/25 sm:block" />
        <input
          id="studio-title" value={draft.title} maxLength={120} onChange={(e) => patch({ title: e.target.value })} placeholder="Judul karyamu"
          aria-label="Judul karya" aria-invalid={titleError}
          className={`min-w-0 flex-1 bg-transparent font-display text-lg font-bold tracking-tight outline-none placeholder:text-[#0E0E0F]/30 md:text-2xl ${titleError ? 'shadow-[0_2px_0_#B3261E]' : ''}`}
        />
        <span aria-live="polite" className={`hidden shrink-0 font-mono text-[10px] md:block ${saveState === 'full' ? 'text-[#B3261E]' : 'text-[#55555A]'}`}>{saveState === 'saving' ? <span className="oc-pulse">{status}</span> : status}</span>
        <button type="button" onClick={() => setShowDrafts(true)} className="oc-sweep shrink-0 font-mono text-[11px]">[ Draf{drafts.length ? ` ${drafts.length}` : ''} ]</button>
        <button type="button" onClick={() => setShowDetails(true)} className="oc-sweep shrink-0 font-mono text-[11px] lg:hidden" aria-label="Detail karya">[ Detail{problems.length ? ` ·${problems.length}` : ''} ]</button>
        <Button size="sm" onClick={askPublish} className="shrink-0">Terbitkan</Button>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Rel mode (desktop) */}
        <nav aria-label="Jenis karya" className="hidden w-[92px] shrink-0 flex-col border-r border-[#0E0E0F] md:flex">
          {MODES.map((m, i) => (
            <button key={m.id} type="button" onClick={() => setMode(m.id)} aria-current={draft.mode === m.id} title={m.hint}
              className={`oc-press oc-fade-up group flex flex-1 flex-col items-center justify-center gap-1 border-b border-[#0E0E0F]/20 px-1 py-3 ${draft.mode === m.id ? 'bg-[#0E0E0F] text-[#EDEDEB]' : 'hover:bg-[#E2E2DF]'}`} style={{ ['--i' as string]: i } as React.CSSProperties}>
              <span className="font-display text-xl font-bold tracking-tight">{ModeIcon[m.id]}</span>
              <span className="font-mono text-[10px]">{m.label}</span>
            </button>
          ))}
          <button type="button" onClick={() => startNew(draft.mode)} className="oc-press border-t border-[#0E0E0F] py-3 font-mono text-[10px] hover:bg-[#FFE98A]">+ Baru</button>
        </nav>

        {/* Ruang kerja */}
        <main className="relative min-w-0 flex-1" aria-label={`Ruang kerja ${MODES.find((m) => m.id === draft.mode)?.label}`}>
          <Suspense fallback={fallback}>
            <div key={draft.mode} className="oc-fade-up h-full">
              {draft.mode === 'tulis' && <WriteEditor docKey={draft.id} value={draft.content} onChange={(content) => patch({ content })} />}
              {draft.mode === 'kode' && <CodeWorkbench docKey={draft.id} files={draft.files} onChange={(files) => patch({ files })} />}
              {draft.mode === 'kanvas' && <CanvasEditor ref={canvas} docKey={draft.id} pages={draft.pages} ratio={draft.ratio} onChange={(pages, ratio) => patch({ pages, ratio })} onNotice={say} />}
              {draft.mode === 'unggah' && <UploadPane file={file} onFile={setFile} youtube={draft.youtube} onYoutube={(youtube) => patch({ youtube })} onNotice={say} />}
            </div>
          </Suspense>
        </main>

        {/* Detail (layar lebar) */}
        <aside aria-label="Detail karya" className="hidden w-[320px] shrink-0 overflow-y-auto border-l border-[#0E0E0F] lg:block">
          <DetailsPanel draft={draft} problems={problems} willBeReviewed={willBeReviewed} onChange={patch} />
        </aside>
      </div>

      {/* Bilah mode (HP) */}
      <nav aria-label="Jenis karya" className="grid shrink-0 grid-cols-4 border-t border-[#0E0E0F] pb-[env(safe-area-inset-bottom)] md:hidden">
        {MODES.map((m) => (
          <button key={m.id} type="button" onClick={() => setMode(m.id)} aria-current={draft.mode === m.id}
            className={`oc-press oc-touch flex flex-col items-center gap-0.5 py-2 ${draft.mode === m.id ? 'bg-[#0E0E0F] text-[#EDEDEB]' : ''}`}>
            <span className="font-display text-base font-bold leading-none">{ModeIcon[m.id]}</span>
            <span className="font-mono text-[10px]">{m.label}</span>
          </button>
        ))}
      </nav>

      {/* Info singkat */}
      {notice && <div role="status" aria-live="polite" className="oc-pop fixed inset-x-3 bottom-20 z-[90] mx-auto max-w-md border border-[#0E0E0F] bg-[#FFE98A] px-4 py-3 font-mono text-[11px] shadow-[4px_4px_0_#0E0E0F] md:bottom-6">{notice}</div>}

      {showDetails && (
        <Dialog label="Detail karya" onClose={() => setShowDetails(false)} className="md:max-w-md">
          <DialogHead title="Detail karya" onClose={() => setShowDetails(false)} />
          <DetailsPanel draft={draft} problems={problems} willBeReviewed={willBeReviewed} onChange={patch} />
        </Dialog>
      )}
      {showDrafts && <DraftsDialog drafts={drafts} currentId={draft.id} onOpen={open} onDelete={removeDraft} onNew={() => { startNew(draft.mode); setShowDrafts(false); }} onClose={() => setShowDrafts(false)} />}
      {publish && (
        <PublishDialog draft={draft} state={publish} edisiLabel={edisiLabel} willBeReviewed={willBeReviewed}
          onConfirm={doPublish} onClose={() => setPublish(null)}
          onView={() => navigate(publish.step === 'done' ? `/karya/${publish.id}` : '/karya')}
          onAnother={() => { setPublish(null); open(newDraft(draft.mode)); }} />
      )}
    </div>
  );
};
