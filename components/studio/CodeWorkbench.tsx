import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EditorView, basicSetup } from 'codemirror';
import { EditorState, Compartment } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import { generateCodePreview } from '../../lib/codePreview';
import type { StudioFile } from '../../lib/studio';

interface Props { files: StudioFile[]; onChange: (files: StudioFile[]) => void; docKey: string }

const theme = EditorView.theme({
  '&': { height: '100%', backgroundColor: '#F6F6F4', color: '#0E0E0F', fontSize: '13px' },
  '.cm-scroller': { fontFamily: "'JetBrains Mono', ui-monospace, monospace", lineHeight: '1.6' },
  '.cm-gutters': { backgroundColor: '#EDEDEB', color: '#8A8A8F', border: 'none', borderRight: '1px solid rgba(14,14,15,.15)' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'rgba(255,233,138,.35)' },
  '&.cm-focused': { outline: 'none' },
  '&.cm-focused .cm-cursor': { borderLeftColor: '#0E0E0F', borderLeftWidth: '2px' },
  '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': { backgroundColor: 'rgba(14,14,15,.18)' },
  '.cm-content': { caretColor: '#0E0E0F', paddingBottom: '40px' },
});

const langOf = (l: StudioFile['language']) => (l === 'html' ? html() : l === 'css' ? css() : javascript());

// Editor kode: CodeMirror 6 (ringan dan ramah sentuh, dibanding Monaco) dengan pratinjau hidup di iframe tersandbox.
export const CodeWorkbench: React.FC<Props> = ({ files, onChange, docKey }) => {
  const [active, setActive] = useState(files[0]?.id ?? 'html');
  const [view, setView] = useState<'kode' | 'hasil'>('kode');
  const host = useRef<HTMLDivElement>(null);
  const cm = useRef<EditorView | null>(null);
  const lang = useRef(new Compartment());
  const filesRef = useRef(files); filesRef.current = files;
  const onChangeRef = useRef(onChange); onChangeRef.current = onChange;
  const activeFile = files.find((f) => f.id === active) ?? files[0];

  // Pasang editor sekali, lalu ganti isi saat berpindah berkas atau draf.
  useEffect(() => {
    if (!host.current || !activeFile) return;
    const state = EditorState.create({
      doc: activeFile.content,
      extensions: [
        basicSetup, theme, keymap.of([indentWithTab]), EditorView.lineWrapping,
        lang.current.of(langOf(activeFile.language)),
        EditorView.contentAttributes.of({ 'aria-label': `Kode ${activeFile.name}`, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }),
        EditorView.updateListener.of((u) => {
          if (!u.docChanged) return;
          const text = u.state.doc.toString();
          onChangeRef.current(filesRef.current.map((f) => (f.id === activeFile.id ? { ...f, content: text } : f)));
        }),
      ],
    });
    const v = new EditorView({ state, parent: host.current });
    cm.current = v;
    return () => { v.destroy(); cm.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFile?.id, docKey]);

  useEffect(() => { if (!files.some((f) => f.id === active)) setActive(files[0]?.id ?? 'html'); }, [docKey, files, active]);

  // Pratinjau: ditunda 400 ms setelah berhenti mengetik. Iframe tanpa allow-same-origin, sama seperti halaman karya.
  const [doc, setDoc] = useState(() => generateCodePreview(JSON.stringify(files), 'html'));
  useEffect(() => { const t = setTimeout(() => setDoc(generateCodePreview(JSON.stringify(files), 'html')), 400); return () => clearTimeout(t); }, [files]);
  const [nonce, setNonce] = useState(0);
  const preview = useMemo(() => doc, [doc]);

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      {/* HP: pilih Kode atau Hasil. Desktop: berdampingan. */}
      <div className="flex shrink-0 border-b border-[#0E0E0F]/20 md:hidden" role="tablist" aria-label="Tampilan">
        {(['kode', 'hasil'] as const).map((v) => (
          <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`oc-touch flex-1 py-2 font-mono text-[11px] ${view === v ? 'bg-[#0E0E0F] text-[#EDEDEB]' : ''}`}>[ {v === 'kode' ? 'Kode' : 'Hasil'} ]</button>
        ))}
      </div>

      <section className={`${view === 'kode' ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-1 flex-col md:flex md:basis-1/2`} aria-label="Editor kode">
        <div className="flex shrink-0 overflow-x-auto border-b border-[#0E0E0F]/20 [scrollbar-width:none]" role="tablist" aria-label="Berkas">
          {files.map((f) => (
            <button key={f.id} role="tab" aria-selected={f.id === activeFile?.id} onClick={() => setActive(f.id)}
              className={`oc-touch shrink-0 border-r border-[#0E0E0F]/15 px-4 py-2 font-mono text-[11px] ${f.id === activeFile?.id ? 'bg-[#F6F6F4] shadow-[inset_0_-2px_0_#0E0E0F]' : 'text-[#55555A] hover:text-[#0E0E0F]'}`}>
              {f.name}
            </button>
          ))}
        </div>
        <div ref={host} className="min-h-0 flex-1 overflow-hidden" data-testid="cm-host" />
      </section>

      <section className={`${view === 'hasil' ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-1 flex-col border-[#0E0E0F]/20 md:flex md:basis-1/2 md:border-l`} aria-label="Hasil">
        <div className="flex shrink-0 items-center justify-between border-b border-[#0E0E0F]/20 px-4 py-2 font-mono text-[11px]">
          <span>(Hasil langsung)</span>
          <button onClick={() => setNonce((n) => n + 1)} className="oc-sweep">[ Muat ulang ]</button>
        </div>
        <iframe key={nonce} title="Pratinjau kode" sandbox="allow-scripts" srcDoc={preview} className="min-h-0 w-full flex-1 border-0 bg-white" />
      </section>
    </div>
  );
};
