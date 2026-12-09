import React, { useEffect, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Typography from '@tiptap/extension-typography';
import { PROSE } from '../modern/prose';
import { wordCount } from '../../lib/studio';

interface Props { value: string; onChange: (html: string) => void; docKey: string }

const Btn: React.FC<{ on?: boolean; label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean }> = ({ on, label, onClick, children, disabled }) => (
  <button
    type="button"
    aria-label={label}
    aria-pressed={on}
    title={label}
    disabled={disabled}
    onMouseDown={(e) => e.preventDefault()}
    onClick={onClick}
    className={`oc-press oc-touch grid h-9 min-w-9 shrink-0 place-items-center border px-2 font-mono text-[12px] disabled:opacity-30 ${on ? 'border-[#0E0E0F] bg-[#0E0E0F] text-[#EDEDEB]' : 'border-transparent hover:border-[#0E0E0F]/40'}`}
  >
    {children}
  </button>
);

// Editor tulisan: TipTap dengan gaya baca yang sama seperti halaman karya (apa yang kamu tulis = apa yang dibaca).
export const WriteEditor: React.FC<Props> = ({ value, onChange, docKey }) => {
  // Perubahan dikirim ke Studio dengan jeda singkat lewat ref: memutus rantai pembaruan sinkron editor -> state -> render -> editor
  // yang bisa melewati batas 50 pembaruan bersarang React (error #185) pada ketikan cepat.
  const cb = useRef(onChange); cb.current = onChange;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);
  const flush = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; if (pending.current !== null) { const h = pending.current; pending.current = null; cb.current(h); } };
  useEffect(() => flush, []); // kirim ketikan terakhir saat editor dilepas (ganti tab)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: false, underline: false }),
      Underline,
      Link.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } }),
      Placeholder.configure({ placeholder: 'Mulai menulis… puisi, cerita, esai, apa saja.' }),
      Typography,
    ],
    content: value,
    editorProps: { attributes: { class: `${PROSE} min-h-[50svh] outline-none`, 'aria-label': 'Isi tulisan', spellcheck: 'true', lang: 'id' } },
    onUpdate: ({ editor: e }) => { pending.current = e.isEmpty ? '' : e.getHTML(); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(flush, 150); },
    onBlur: () => flush(),
  }, []);

  // Ganti dokumen (pindah draf) tanpa memasang ulang editor. Dokumen pertama sudah dipasang lewat `content` di atas.
  const mounted = useRef(docKey);
  useEffect(() => {
    if (!editor || mounted.current === docKey) return;
    mounted.current = docKey;
    editor.commands.setContent(value, { emitUpdate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey, editor]);

  if (!editor) return null;

  const link = () => {
    const prev = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('Alamat tautan (kosongkan untuk melepas)', prev ?? 'https://');
    if (url === null) return;
    if (url.trim() === '') editor.chain().focus().extendMarkRange('link').unsetLink().run();
    else if (/^https?:\/\//i.test(url.trim())) editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run();
  };

  const words = wordCount(value);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div role="toolbar" aria-label="Format tulisan" className="flex shrink-0 gap-1 overflow-x-auto border-b border-[#0E0E0F]/20 bg-[#EDEDEB] px-3 py-1.5 [scrollbar-width:none]">
        <Btn label="Judul besar" on={editor.isActive('heading', { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>H1</Btn>
        <Btn label="Judul sedang" on={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>H2</Btn>
        <span className="mx-1 w-px shrink-0 bg-[#0E0E0F]/20" />
        <Btn label="Tebal" on={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><b>B</b></Btn>
        <Btn label="Miring" on={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><i>I</i></Btn>
        <Btn label="Garis bawah" on={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}><u>U</u></Btn>
        <span className="mx-1 w-px shrink-0 bg-[#0E0E0F]/20" />
        <Btn label="Kutipan" on={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}>&ldquo;</Btn>
        <Btn label="Daftar poin" on={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>• —</Btn>
        <Btn label="Daftar angka" on={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>1.</Btn>
        <Btn label="Tautan" on={editor.isActive('link')} onClick={link}>↗</Btn>
        <Btn label="Garis pemisah" onClick={() => editor.chain().focus().setHorizontalRule().run()}>―</Btn>
        <span className="mx-1 w-px shrink-0 bg-[#0E0E0F]/20" />
        <Btn label="Urungkan" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}>↶</Btn>
        <Btn label="Ulangi" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}>↷</Btn>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-8 md:px-10" onClick={() => editor.chain().focus().run()}>
        <div className="mx-auto max-w-[68ch]"><EditorContent editor={editor} /></div>
      </div>
      <div className="flex shrink-0 justify-between border-t border-[#0E0E0F]/20 px-4 py-1.5 font-mono text-[10px] text-[#55555A]">
        <span>{words} kata</span>
        <span>≈ {Math.max(1, Math.round(words / 200))} menit baca</span>
      </div>
    </div>
  );
};
