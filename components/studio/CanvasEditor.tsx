import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { compressImage } from '../../lib/image-compression';
import { FONTS, MAX_PAGES, PALETTE, RATIOS, type CanvasRatio } from '../../lib/studio';

type Fabric = typeof import('fabric');
export interface CanvasHandle { exportPages: () => Promise<Blob[]> }
interface Props { pages: string[]; ratio: CanvasRatio; onChange: (pages: string[], ratio: CanvasRatio) => void; docKey: string; onNotice: (msg: string) => void }

interface Sel { kind: 'none' | 'text' | 'shape' | 'image' | 'multi'; fill: string; size: number; font: string; align: string; bold: boolean; opacity: number }
const NONE: Sel = { kind: 'none', fill: '#0E0E0F', size: 72, font: 'Archivo', align: 'left', bold: true, opacity: 1 };
const PROPS = ['name'];

const Tool: React.FC<{ label: string; on?: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }> = ({ label, on, onClick, children, disabled }) => (
  <button type="button" aria-label={label} title={label} aria-pressed={on} disabled={disabled} onClick={onClick}
    className={`oc-press oc-touch grid h-10 min-w-10 shrink-0 place-items-center border px-2.5 font-mono text-[11px] disabled:opacity-30 ${on ? 'border-[#0E0E0F] bg-[#0E0E0F] text-[#EDEDEB]' : 'border-[#0E0E0F]/25 hover:border-[#0E0E0F]'}`}>
    {children}
  </button>
);

const Swatches: React.FC<{ value: string; onPick: (c: string) => void; label: string }> = ({ value, onPick, label }) => (
  <div className="flex items-center gap-1.5" role="group" aria-label={label}>
    {PALETTE.map((c) => (
      <button key={c} type="button" aria-label={`${label} ${c}`} onClick={() => onPick(c)}
        className={`oc-press h-7 w-7 shrink-0 border ${value.toLowerCase() === c.toLowerCase() ? 'border-[#0E0E0F] outline outline-2 outline-offset-2 outline-[#0E0E0F]' : 'border-[#0E0E0F]/30'}`} style={{ background: c }} />
    ))}
    <label className="oc-press relative grid h-7 w-7 shrink-0 cursor-pointer place-items-center border border-dashed border-[#0E0E0F]/50 font-mono text-[10px]" title="Warna lain">
      +<input type="color" aria-label={`${label} kustom`} value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#0e0e0f'} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
    </label>
  </div>
);

// Kanvas desain: Fabric.js (MIT), dimuat malas. Beberapa halaman, tampil sesuai layar, diekspor ke WebP resolusi penuh.
export const CanvasEditor = forwardRef<CanvasHandle, Props>(({ pages, ratio, onChange, docKey, onNotice }, ref) => {
  const wrap = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const fab = useRef<Fabric | null>(null);
  const cv = useRef<any>(null);
  const pagesRef = useRef(pages); pagesRef.current = pages;
  const ratioRef = useRef(ratio); ratioRef.current = ratio;
  const cbRef = useRef(onChange); cbRef.current = onChange;
  const idx = useRef(0);
  const loading = useRef(false);
  const history = useRef<string[]>([]);
  const hpos = useRef(-1);
  const saveT = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [ready, setReady] = useState(false);
  const [cur, setCur] = useState(0);
  const [sel, setSel] = useState<Sel>(NONE);
  const [drawing, setDrawing] = useState(false);
  const [brush, setBrush] = useState({ color: '#0E0E0F', width: 8 });
  const [bg, setBg] = useState('#EDEDEB');
  const [empty, setEmpty] = useState(true);
  const [hist, setHist] = useState({ undo: false, redo: false });
  const fileIn = useRef<HTMLInputElement>(null);

  const { w: W, h: H } = RATIOS[ratio];

  const snapshot = useCallback((): string => JSON.stringify(cv.current.toObject(PROPS)), []);

  const flush = useCallback(() => {
    if (!cv.current || loading.current) return;
    const json = snapshot();
    const next = pagesRef.current.slice();
    next[idx.current] = cv.current.getObjects().length ? json : '';
    cbRef.current(next, ratioRef.current);
    setEmpty(!cv.current.getObjects().length);
  }, [snapshot]);

  const pushHistory = useCallback(() => {
    if (loading.current || !cv.current) return;
    const json = snapshot();
    history.current = history.current.slice(0, hpos.current + 1);
    if (history.current[history.current.length - 1] !== json) history.current.push(json);
    if (history.current.length > 40) history.current.shift();
    hpos.current = history.current.length - 1;
    setHist({ undo: hpos.current > 0, redo: false });
  }, [snapshot]);

  const changed = useCallback(() => {
    pushHistory();
    if (saveT.current) clearTimeout(saveT.current);
    saveT.current = setTimeout(flush, 350);
  }, [flush, pushHistory]);

  const readSel = useCallback(() => {
    const c = cv.current; if (!c) return;
    const o = c.getActiveObject();
    if (!o) { setSel(NONE); return; }
    const t = o.type as string;
    const multi = t === 'activeselection' || t === 'activeSelection';
    const isText = t === 'textbox' || t === 'i-text' || t === 'text';
    setSel({
      kind: multi ? 'multi' : isText ? 'text' : t === 'image' ? 'image' : 'shape',
      fill: typeof o.fill === 'string' ? o.fill : '#0E0E0F',
      size: Math.round(o.fontSize ?? 72), font: o.fontFamily ?? 'Archivo', align: o.textAlign ?? 'left',
      bold: Number(o.fontWeight) >= 600 || o.fontWeight === 'bold', opacity: o.opacity ?? 1,
    });
  }, []);

  const fit = useCallback(() => {
    const c = cv.current, el = wrap.current; if (!c || !el) return;
    const { w, h } = RATIOS[ratioRef.current];
    const pad = 24;
    const z = Math.min((el.clientWidth - pad) / w, (el.clientHeight - pad) / h, 1);
    if (!(z > 0)) return;
    c.setZoom(z);
    c.setDimensions({ width: Math.round(w * z), height: Math.round(h * z) });
    c.requestRenderAll();
  }, []);

  const loadPage = useCallback(async (i: number) => {
    const c = cv.current; if (!c) return;
    loading.current = true;
    try {
      c.discardActiveObject();
      const raw = pagesRef.current[i];
      if (raw) await c.loadFromJSON(raw); else { c.clear(); c.backgroundColor = '#EDEDEB'; }
      setBg(typeof c.backgroundColor === 'string' ? c.backgroundColor : '#EDEDEB');
      c.requestRenderAll();
    } finally { loading.current = false; }
    history.current = [JSON.stringify(c.toObject(PROPS))]; hpos.current = 0; setHist({ undo: false, redo: false });
    setEmpty(!c.getObjects().length); setSel(NONE);
  }, []);

  // Pasang kanvas sekali per dokumen.
  useEffect(() => {
    let dead = false;
    let canvas: any = null;
    (async () => {
      const f = (fab.current ??= await import('fabric'));
      await Promise.all(FONTS.map((x) => document.fonts?.load(`700 40px "${x.css}"`).catch(() => undefined)));
      if (dead || !host.current) return;
      const el = document.createElement('canvas');
      host.current.appendChild(el);
      canvas = new f.Canvas(el, { backgroundColor: '#EDEDEB', preserveObjectStacking: true, selection: true, allowTouchScrolling: false });
      cv.current = canvas;
      idx.current = 0; setCur(0);
      canvas.on('object:added', changed); canvas.on('object:removed', changed); canvas.on('object:modified', changed);
      canvas.on('selection:created', readSel); canvas.on('selection:updated', readSel); canvas.on('selection:cleared', readSel);
      canvas.on('path:created', () => undefined);
      await loadPage(0);
      if (dead) return;
      fit(); setReady(true);
    })();
    const ro = new ResizeObserver(() => fit());
    if (wrap.current) ro.observe(wrap.current);
    return () => {
      dead = true; ro.disconnect();
      if (saveT.current) clearTimeout(saveT.current);
      setReady(false);
      const c = canvas; cv.current = null;
      if (c) { try { c.dispose(); } catch { /* sudah dibuang */ } }
      if (host.current) host.current.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey]);

  // Rasio berubah: ukuran logis kanvas ikut.
  useEffect(() => { if (ready) { fit(); flush(); } }, [ratio, ready, fit, flush]);

  // Mode pensil.
  useEffect(() => {
    const c = cv.current, f = fab.current; if (!c || !f || !ready) return;
    c.isDrawingMode = drawing;
    if (drawing) { const b = new f.PencilBrush(c); b.color = brush.color; b.width = brush.width; c.freeDrawingBrush = b; }
  }, [drawing, brush, ready]);

  // Pintasan keyboard saat fokus berada di area kanvas.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const c = cv.current; if (!c || !wrap.current?.contains(document.activeElement) && document.activeElement !== document.body) return;
      const t = e.target as HTMLElement; if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      const o = c.getActiveObject(); if (o?.isEditing) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && o) { e.preventDefault(); remove(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) void redo(); else void undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && o) { e.preventDefault(); duplicate(); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------------------------------------------------------- aksi
  const add = (o: any, select = true) => {
    const c = cv.current; if (!c) return;
    setDrawing(false);
    const { w, h } = RATIOS[ratioRef.current];
    o.set({ left: w / 2, top: h / 2, originX: 'center', originY: 'center' });
    c.add(o); if (select) c.setActiveObject(o); c.requestRenderAll();
  };
  const addText = (text = 'Ketik di sini', extra: Record<string, unknown> = {}) => {
    const f = fab.current!; const { w } = RATIOS[ratioRef.current];
    add(new f.Textbox(text, { width: w * 0.8, fontSize: 96, fontFamily: 'Archivo', fontWeight: 800, fill: '#0E0E0F', textAlign: 'left', ...extra }));
  };
  const addRect = () => { const f = fab.current!; add(new f.Rect({ width: 480, height: 320, fill: '#FFE98A' })); };
  const addCircle = () => { const f = fab.current!; add(new f.Circle({ radius: 200, fill: '#C73A57' })); };
  const addTriangle = () => { const f = fab.current!; add(new f.Triangle({ width: 400, height: 360, fill: '#2B50E8' })); };

  const addImage = async (file: File) => {
    const f = fab.current; if (!f) return;
    if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type)) { onNotice('Pakai gambar JPG, PNG, WebP, GIF, atau AVIF.'); return; }
    if (file.size > 15 * 1024 * 1024) { onNotice('Gambar terlalu besar (maksimal 15 MB).'); return; }
    try {
      const small = file.type === 'image/gif' ? file : await compressImage(file, { maxSizeMB: 0.8, maxWidthOrHeight: 1600 });
      const url = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(small); });
      const img = await f.FabricImage.fromURL(url);
      const { w, h } = RATIOS[ratioRef.current];
      img.scale(Math.min((w * 0.9) / img.width, (h * 0.9) / img.height, 1));
      add(img);
    } catch { onNotice('Gambar tidak bisa dibuka. Coba berkas lain.'); }
  };

  const active = () => cv.current?.getActiveObject();
  const apply = (props: Record<string, unknown>) => {
    const o = active(); if (!o) return;
    const targets = o.type === 'activeselection' || o.type === 'activeSelection' ? o.getObjects() : [o];
    targets.forEach((t: any) => t.set(props));
    cv.current.requestRenderAll(); changed(); readSel();
  };
  const remove = () => { const c = cv.current, o = active(); if (!c || !o) return; (o.type === 'activeselection' || o.type === 'activeSelection' ? o.getObjects() : [o]).forEach((t: any) => c.remove(t)); c.discardActiveObject(); c.requestRenderAll(); };
  const duplicate = async () => { const c = cv.current, o = active(); if (!c || !o) return; const cl = await o.clone(); cl.set({ left: (o.left ?? 0) + 40, top: (o.top ?? 0) + 40 }); c.add(cl); c.setActiveObject(cl); c.requestRenderAll(); };
  const order = (front: boolean) => { const c = cv.current, o = active(); if (!c || !o) return; if (front) c.bringObjectToFront(o); else c.sendObjectToBack(o); c.requestRenderAll(); changed(); };
  const restore = async (json: string) => { loading.current = true; try { await cv.current.loadFromJSON(json); cv.current.requestRenderAll(); } finally { loading.current = false; } setBg(typeof cv.current.backgroundColor === 'string' ? cv.current.backgroundColor : '#EDEDEB'); setEmpty(!cv.current.getObjects().length); setSel(NONE); flush(); };
  const undo = async () => { if (hpos.current <= 0) return; hpos.current -= 1; await restore(history.current[hpos.current]); setHist({ undo: hpos.current > 0, redo: true }); };
  const redo = async () => { if (hpos.current >= history.current.length - 1) return; hpos.current += 1; await restore(history.current[hpos.current]); setHist({ undo: true, redo: hpos.current < history.current.length - 1 }); };
  const setBackground = (c: string) => { cv.current.backgroundColor = c; setBg(c); cv.current.requestRenderAll(); changed(); };

  const goTo = async (i: number) => {
    if (i === idx.current || i < 0 || i >= pagesRef.current.length) return;
    if (saveT.current) clearTimeout(saveT.current);
    flush();
    idx.current = i; setCur(i);
    await loadPage(i);
  };
  const addPage = async () => {
    if (pagesRef.current.length >= MAX_PAGES) { onNotice(`Maksimal ${MAX_PAGES} halaman.`); return; }
    flush();
    const next = [...pagesRef.current, ''];
    pagesRef.current = next; cbRef.current(next, ratioRef.current);
    idx.current = next.length - 1; setCur(idx.current);
    await loadPage(idx.current);
  };
  const delPage = async () => {
    if (pagesRef.current.length <= 1) { remove(); cv.current?.clear(); cv.current.backgroundColor = '#EDEDEB'; setBg('#EDEDEB'); flush(); return; }
    const next = pagesRef.current.filter((_, i) => i !== idx.current);
    pagesRef.current = next; idx.current = Math.min(idx.current, next.length - 1); setCur(idx.current);
    cbRef.current(next, ratioRef.current);
    await loadPage(idx.current);
  };

  const template = (kind: 'poster' | 'kutipan' | 'meme') => {
    const f = fab.current!; const c = cv.current; const { w, h } = RATIOS[ratioRef.current];
    loading.current = true;
    c.clear();
    const T = (text: string, o: Record<string, unknown>) => new f.Textbox(text, { originX: 'center', originY: 'center', left: w / 2, width: w * 0.84, ...o });
    if (kind === 'poster') {
      c.backgroundColor = '#FFE98A';
      c.add(new f.Rect({ left: w * 0.08, top: h * 0.08, width: w * 0.84, height: 6, fill: '#0E0E0F' }));
      c.add(T('JUDUL BESAR', { top: h * 0.4, fontSize: 170, fontFamily: 'Archivo', fontWeight: 900, fill: '#0E0E0F', textAlign: 'left' }));
      c.add(T('Keterangan singkat di sini', { top: h * 0.62, fontSize: 48, fontFamily: 'JetBrains Mono', fontWeight: 400, fill: '#0E0E0F', textAlign: 'left' }));
    } else if (kind === 'kutipan') {
      c.backgroundColor = '#0E0E0F';
      c.add(T('“Tulis kutipanmu di sini.”', { top: h * 0.46, fontSize: 110, fontFamily: 'Instrument Serif', fontWeight: 400, fill: '#EDEDEB', textAlign: 'center' }));
      c.add(T('— nama', { top: h * 0.74, fontSize: 40, fontFamily: 'JetBrains Mono', fontWeight: 400, fill: '#FFE98A', textAlign: 'center' }));
    } else {
      c.backgroundColor = '#2B2B2E';
      const st = { fontSize: 120, fontFamily: 'Archivo', fontWeight: 900, fill: '#FFFFFF', stroke: '#0E0E0F', strokeWidth: 8, paintFirst: 'stroke', textAlign: 'center' };
      c.add(T('TEKS ATAS', { top: h * 0.12, ...st }));
      c.add(T('TEKS BAWAH', { top: h * 0.88, ...st }));
    }
    loading.current = false;
    setBg(String(c.backgroundColor)); c.requestRenderAll(); setSel(NONE); pushHistory(); flush();
  };

  useImperativeHandle(ref, () => ({
    async exportPages() {
      const f = fab.current; if (!f || !cv.current) return [];
      if (saveT.current) clearTimeout(saveT.current);
      flush();
      const { w, h } = RATIOS[ratioRef.current];
      const out: Blob[] = [];
      for (const raw of pagesRef.current) {
        if (!raw) continue;
        const sc = new f.StaticCanvas(undefined, { width: w, height: h, renderOnAddRemove: false });
        await sc.loadFromJSON(raw);
        sc.setDimensions({ width: w, height: h });
        sc.renderAll();
        const b = await sc.toBlob({ format: 'webp', quality: 0.92, multiplier: 1 });
        await sc.dispose();
        if (b) out.push(b);
      }
      return out;
    },
  }), [flush]);

  const showText = sel.kind === 'text' || sel.kind === 'multi';
  const hasSel = sel.kind !== 'none';

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="canvas-editor">
      {/* Properti kontekstual */}
      <div className="flex min-h-[52px] shrink-0 items-center gap-4 overflow-x-auto border-b border-[#0E0E0F]/20 px-3 py-1.5 [scrollbar-width:none]" aria-label="Properti">
        {drawing ? (
          <>
            <span className="shrink-0 font-mono text-[10px] text-[#55555A]">(Pensil)</span>
            <Swatches label="Warna pensil" value={brush.color} onPick={(c) => setBrush((b) => ({ ...b, color: c }))} />
            <label className="flex shrink-0 items-center gap-2 font-mono text-[10px]">Tebal
              <input type="range" min={2} max={48} value={brush.width} onChange={(e) => setBrush((b) => ({ ...b, width: +e.target.value }))} aria-label="Tebal pensil" className="w-24 accent-[#0E0E0F]" />
            </label>
          </>
        ) : hasSel ? (
          <>
            {sel.kind !== 'image' && <Swatches label="Warna isi" value={sel.fill} onPick={(c) => apply({ fill: c })} />}
            {showText && (
              <>
                <select aria-label="Huruf" value={sel.font} onChange={(e) => apply({ fontFamily: e.target.value })} className="h-8 shrink-0 border border-[#0E0E0F]/30 bg-transparent px-2 font-mono text-[11px]">
                  {FONTS.map((x) => <option key={x.id} value={x.css}>{x.label}</option>)}
                </select>
                <label className="flex shrink-0 items-center gap-2 font-mono text-[10px]">Ukuran
                  <input type="range" min={16} max={300} value={sel.size} onChange={(e) => apply({ fontSize: +e.target.value })} aria-label="Ukuran huruf" className="w-24 accent-[#0E0E0F]" />
                </label>
                <div className="flex shrink-0 gap-1" role="group" aria-label="Perataan">
                  {(['left', 'center', 'right'] as const).map((a) => <Tool key={a} label={`Rata ${a === 'left' ? 'kiri' : a === 'center' ? 'tengah' : 'kanan'}`} on={sel.align === a} onClick={() => apply({ textAlign: a })}>{a === 'left' ? '⇤' : a === 'center' ? '↔' : '⇥'}</Tool>)}
                  <Tool label="Tebal" on={sel.bold} onClick={() => apply({ fontWeight: sel.bold ? 400 : 800 })}><b>B</b></Tool>
                </div>
              </>
            )}
            <label className="flex shrink-0 items-center gap-2 font-mono text-[10px]">Buram
              <input type="range" min={0.1} max={1} step={0.05} value={sel.opacity} onChange={(e) => apply({ opacity: +e.target.value })} aria-label="Kepekatan" className="w-20 accent-[#0E0E0F]" />
            </label>
          </>
        ) : (
          <>
            <span className="shrink-0 font-mono text-[10px] text-[#55555A]">(Latar)</span>
            <Swatches label="Warna latar" value={bg} onPick={setBackground} />
            <label className="ml-auto flex shrink-0 items-center gap-2 font-mono text-[10px]">Rasio
              <select aria-label="Rasio kanvas" value={ratio} onChange={(e) => cbRef.current(pagesRef.current, e.target.value as CanvasRatio)} className="h-8 border border-[#0E0E0F]/30 bg-transparent px-2">
                {(Object.keys(RATIOS) as CanvasRatio[]).map((r) => <option key={r} value={r}>{RATIOS[r].label}</option>)}
              </select>
            </label>
          </>
        )}
      </div>

      {/* Area kerja */}
      <div ref={wrap} className="oc-grid-paper relative grid min-h-0 flex-1 place-items-center overflow-hidden bg-[#E2E2DF]" onPointerDown={() => (document.activeElement as HTMLElement | null)?.blur?.()}>
        <div ref={host} className={`oc-pop shadow-[0_24px_48px_-28px_rgba(14,14,15,.7)] ${ready ? '' : 'opacity-0'}`} style={{ width: 'fit-content', height: 'fit-content', touchAction: 'none' }} data-w={W} data-h={H} />
        {!ready && <div className="absolute inset-0 grid place-items-center font-mono text-[11px] text-[#55555A]"><span className="oc-pulse">Memuat kanvas…</span></div>}
        {ready && empty && !drawing && (
          <div className="oc-fade-up pointer-events-none absolute inset-x-0 bottom-3 flex flex-wrap items-center justify-center gap-2 px-3">
            <span className="pointer-events-none font-mono text-[10px] text-[#55555A]">Mulai dari</span>
            {([['poster', 'Poster'], ['kutipan', 'Kutipan'], ['meme', 'Meme']] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => template(k)} className="oc-press oc-touch pointer-events-auto border border-[#0E0E0F] bg-[#EDEDEB] px-3 py-1.5 font-mono text-[11px] hover:bg-[#FFE98A]">[ {l} ]</button>
            ))}
          </div>
        )}
      </div>

      {/* Halaman */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-t border-[#0E0E0F]/20 px-3 py-1.5 [scrollbar-width:none]" aria-label="Halaman">
        <span className="shrink-0 font-mono text-[10px] text-[#55555A]">(Halaman)</span>
        {pages.map((_, i) => <Tool key={i} label={`Halaman ${i + 1}`} on={i === cur} onClick={() => goTo(i)}>{i + 1}</Tool>)}
        <Tool label="Tambah halaman" onClick={addPage}>+</Tool>
        <Tool label="Hapus halaman ini" onClick={delPage} disabled={pages.length <= 1 && empty}>✕</Tool>
      </div>

      {/* Alat */}
      <div role="toolbar" aria-label="Alat kanvas" className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-t border-[#0E0E0F] bg-[#EDEDEB] px-3 py-2 [scrollbar-width:none]">
        <Tool label="Pilih" on={!drawing} onClick={() => setDrawing(false)}>↖</Tool>
        <Tool label="Teks" onClick={() => addText()}>T</Tool>
        <Tool label="Kotak" onClick={addRect}>▭</Tool>
        <Tool label="Lingkaran" onClick={addCircle}>○</Tool>
        <Tool label="Segitiga" onClick={addTriangle}>△</Tool>
        <Tool label="Gambar" onClick={() => fileIn.current?.click()}>Img</Tool>
        <Tool label="Pensil" on={drawing} onClick={() => setDrawing((d) => !d)}>✎</Tool>
        <span className="mx-1 h-6 w-px shrink-0 bg-[#0E0E0F]/25" />
        <Tool label="Urungkan" onClick={undo} disabled={!hist.undo}>↶</Tool>
        <Tool label="Ulangi" onClick={redo} disabled={!hist.redo}>↷</Tool>
        <Tool label="Gandakan" onClick={duplicate} disabled={!hasSel}>⧉</Tool>
        <Tool label="Ke depan" onClick={() => order(true)} disabled={!hasSel}>⤒</Tool>
        <Tool label="Ke belakang" onClick={() => order(false)} disabled={!hasSel}>⤓</Tool>
        <Tool label="Hapus objek" onClick={remove} disabled={!hasSel}>Del</Tool>
        <input ref={fileIn} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" hidden aria-label="Pilih gambar" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void addImage(f); }} />
      </div>
    </div>
  );
});
CanvasEditor.displayName = 'CanvasEditor';
