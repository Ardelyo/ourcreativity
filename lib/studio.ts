// Model Studio: tipe, validasi, berkas, dan draf. Murni (tanpa React/Supabase) supaya bisa diuji unit.
import { DIVISI_OPTIONS, youtubeId } from './works';

export type StudioMode = 'tulis' | 'kode' | 'kanvas' | 'unggah';
export type WorkType = 'text' | 'code' | 'image' | 'video' | 'meme';

export interface StudioFile { id: string; name: string; language: 'html' | 'css' | 'javascript'; content: string; isMain?: boolean }

export interface StudioDraft {
  id: string;
  mode: StudioMode;
  title: string;
  description: string;
  division: string;
  tags: string[];
  /** Tulis: HTML dari editor. */
  content: string;
  /** Unggah: tautan YouTube (bila tidak mengunggah berkas). */
  youtube: string;
  files: StudioFile[];
  /** Kanvas: satu JSON Fabric per halaman. */
  pages: string[];
  /** Kanvas: rasio kanvas. */
  ratio: CanvasRatio;
  updatedAt: string;
}

export const MODES: { id: StudioMode; label: string; hint: string; division: string }[] = [
  { id: 'tulis', label: 'Tulis', hint: 'Puisi, cerpen, esai, catatan', division: 'writing' },
  { id: 'kode', label: 'Kode', hint: 'HTML, CSS, JavaScript langsung jalan', division: 'coding' },
  { id: 'kanvas', label: 'Kanvas', hint: 'Poster, ilustrasi, meme, slide', division: 'graphics' },
  { id: 'unggah', label: 'Unggah', hint: 'Foto, video, atau tautan YouTube', division: 'photography' },
];

export type CanvasRatio = '1:1' | '4:5' | '9:16' | '16:9';
export const RATIOS: Record<CanvasRatio, { w: number; h: number; label: string }> = {
  '1:1': { w: 1080, h: 1080, label: 'Kotak 1:1' },
  '4:5': { w: 1080, h: 1350, label: 'Potret 4:5' },
  '9:16': { w: 1080, h: 1920, label: 'Cerita 9:16' },
  '16:9': { w: 1920, h: 1080, label: 'Lebar 16:9' },
};

export const DEFAULT_FILES: StudioFile[] = [
  { id: 'html', name: 'index.html', language: 'html', isMain: true, content: '<main>\n  <h1>Halo, dunia</h1>\n  <button id="tombol">Klik aku</button>\n</main>\n' },
  { id: 'css', name: 'style.css', language: 'css', content: 'body { font-family: system-ui, sans-serif; background: #0e0e0f; color: #ededeb; display: grid; place-items: center; min-height: 100vh; margin: 0; }\nbutton { font: inherit; padding: .6rem 1.2rem; border: 1px solid currentColor; background: none; color: inherit; cursor: pointer; }\n' },
  { id: 'js', name: 'script.js', language: 'javascript', content: "document.getElementById('tombol').addEventListener('click', () => {\n  document.querySelector('h1').textContent = 'Terima kasih!';\n});\n" },
];

export const newId = (): string => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2, 12));

export const newDraft = (mode: StudioMode = 'tulis'): StudioDraft => ({
  id: newId(),
  mode,
  title: '',
  description: '',
  division: MODES.find((m) => m.id === mode)!.division,
  tags: [],
  content: '',
  youtube: '',
  files: DEFAULT_FILES.map((f) => ({ ...f })),
  pages: [''],
  ratio: '4:5',
  updatedAt: new Date().toISOString(),
});

/** Jenis karya di database untuk draf ini. */
export const workTypeOf = (d: Pick<StudioDraft, 'mode' | 'division'>, media?: { kind: 'image' | 'video' | 'youtube' | 'none' }): WorkType => {
  if (d.mode === 'tulis') return 'text';
  if (d.mode === 'kode') return 'code';
  if (d.mode === 'kanvas') return d.division === 'meme' ? 'meme' : 'image';
  return media?.kind === 'video' || media?.kind === 'youtube' ? 'video' : 'image';
};

/** Edisi yang masuk akal per mode, supaya pemilih tidak menawarkan pasangan yang janggal. */
export const divisionsFor = (mode: StudioMode): { id: string; label: string }[] => {
  const ids: Record<StudioMode, string[]> = {
    tulis: ['writing'],
    kode: ['coding'],
    kanvas: ['graphics', 'illustration', 'meme', 'photography'],
    unggah: ['photography', 'video', 'graphics', 'illustration', 'meme'],
  };
  return DIVISI_OPTIONS.filter((d) => ids[mode].includes(d.id));
};

// ---------------------------------------------------------------- tautan YouTube
export const youtubeIdOf = (url: string): string | null => youtubeId(url.trim());

// ---------------------------------------------------------------- berkas
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
export const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
export const MAX_IMAGE_MB = 15;
export const MAX_VIDEO_MB = 50;

export type MediaKind = 'image' | 'video';
export interface FileCheck { ok: boolean; kind?: MediaKind; error?: string }

/** Tipe dan ukuran harus cocok dengan yang diizinkan bucket `works` (lihat migrasi 20261209). */
export const checkMediaFile = (f: { name: string; type: string; size: number }): FileCheck => {
  const mb = f.size / 1024 / 1024;
  if (IMAGE_TYPES.includes(f.type)) {
    return mb > MAX_IMAGE_MB ? { ok: false, error: `Gambar terlalu besar (${mb.toFixed(1)} MB). Maksimal ${MAX_IMAGE_MB} MB.` } : { ok: true, kind: 'image' };
  }
  if (VIDEO_TYPES.includes(f.type)) {
    return mb > MAX_VIDEO_MB ? { ok: false, error: `Video terlalu besar (${mb.toFixed(1)} MB). Maksimal ${MAX_VIDEO_MB} MB. Kompres dulu atau tempel tautan YouTube.` } : { ok: true, kind: 'video' };
  }
  return { ok: false, error: `Format "${f.type || f.name.split('.').pop() || 'tidak dikenal'}" tidak didukung. Pakai JPG, PNG, WebP, GIF, AVIF, MP4, WebM, atau MOV.` };
};

// ---------------------------------------------------------------- kesiapan terbit
export interface Problem { field: 'title' | 'content' | 'media' | 'division'; message: string }

const textOf = (html: string): string => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
export const wordCount = (html: string): number => { const t = textOf(html); return t ? t.split(' ').length : 0; };

export interface Readiness { hasMedia: boolean; canvasObjects: number }

export const problemsOf = (d: StudioDraft, r: Readiness): Problem[] => {
  const out: Problem[] = [];
  if (d.title.trim().length < 3) out.push({ field: 'title', message: 'Beri judul minimal 3 huruf.' });
  if (d.title.trim().length > 120) out.push({ field: 'title', message: 'Judul maksimal 120 huruf.' });
  if (!divisionsFor(d.mode).some((x) => x.id === d.division)) out.push({ field: 'division', message: 'Pilih edisi untuk karyamu.' });
  if (d.mode === 'tulis' && wordCount(d.content) < 5) out.push({ field: 'content', message: 'Tulisanmu masih terlalu pendek (minimal 5 kata).' });
  if (d.mode === 'kode') {
    const html = d.files.find((f) => f.language === 'html');
    if (!html || html.content.trim().length < 10) out.push({ field: 'content', message: 'Isi index.html dulu supaya ada yang bisa dilihat.' });
  }
  if (d.mode === 'kanvas' && r.canvasObjects < 1) out.push({ field: 'content', message: 'Kanvasmu masih kosong. Tambahkan teks, bentuk, atau gambar.' });
  if (d.mode === 'unggah' && !r.hasMedia && !youtubeIdOf(d.youtube)) out.push({ field: 'media', message: 'Pilih foto atau video, atau tempel tautan YouTube.' });
  return out;
};

export const parseTags = (raw: string): string[] => {
  const seen = new Set<string>();
  for (const t of raw.split(/[,\n]/)) {
    const v = t.trim().toLowerCase().replace(/^#/, '').replace(/[^a-z0-9_\-À-ɏ ]/gi, '').replace(/\s+/g, '-').slice(0, 24);
    if (v) seen.add(v);
    if (seen.size >= 8) break;
  }
  return [...seen];
};

// ---------------------------------------------------------------- draf (localStorage)
export const DRAFT_KEY = 'oc_studio_v3_drafts';
export const LEGACY_DRAFT_KEY = 'oc_studio_v2_drafts';
export const MAX_DRAFTS = 20;

const MODE_OF_LEGACY: Record<string, StudioMode> = { text: 'tulis', code: 'kode', image: 'kanvas', meme: 'kanvas', slide: 'kanvas', video: 'unggah' };

/** Draf versi lama (v2) dibawa ke format baru. Karya kanvas lama tidak bisa dibuka ulang di editor baru, jadi hanya judul dan deskripsinya yang dibawa. */
export const fromLegacyDraft = (l: any): StudioDraft | null => {
  if (!l || typeof l !== 'object' || typeof l.id !== 'string') return null;
  const mode = MODE_OF_LEGACY[String(l.mode)] ?? 'tulis';
  const d = newDraft(mode);
  d.id = l.id;
  d.title = typeof l.title === 'string' ? l.title.slice(0, 120) : '';
  d.description = typeof l.description === 'string' ? l.description : '';
  d.tags = Array.isArray(l.tags) ? l.tags.filter((t: unknown) => typeof t === 'string').slice(0, 8) : [];
  if (mode === 'tulis') d.content = typeof l.content === 'string' ? l.content : '';
  if (mode === 'unggah') d.youtube = typeof l.content === 'string' && youtubeIdOf(l.content) ? l.content : '';
  if (mode === 'kode' && Array.isArray(l.codeFiles)) {
    const fs = l.codeFiles
      .filter((f: any) => f && typeof f.content === 'string' && ['html', 'css', 'javascript'].includes(f.language))
      .map((f: any) => ({ id: String(f.id ?? f.name), name: String(f.name), language: f.language, content: f.content, isMain: !!f.isMain }));
    if (fs.length) d.files = fs;
  }
  const allowed = divisionsFor(mode).map((x) => x.id);
  d.division = allowed.includes(l.division) ? l.division : allowed[0];
  d.updatedAt = typeof l.lastSaved === 'string' ? l.lastSaved : d.updatedAt;
  return d;
};

export const sanitizeDraft = (x: any): StudioDraft | null => {
  if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !MODES.some((m) => m.id === x.mode)) return null;
  const base = newDraft(x.mode);
  return {
    ...base,
    id: x.id,
    title: typeof x.title === 'string' ? x.title.slice(0, 120) : '',
    description: typeof x.description === 'string' ? x.description : '',
    division: typeof x.division === 'string' ? x.division : base.division,
    tags: Array.isArray(x.tags) ? x.tags.filter((t: unknown) => typeof t === 'string').slice(0, 8) : [],
    content: typeof x.content === 'string' ? x.content : '',
    youtube: typeof x.youtube === 'string' ? x.youtube : '',
    files: Array.isArray(x.files) && x.files.length ? x.files : base.files,
    pages: Array.isArray(x.pages) && x.pages.length ? x.pages.filter((p: unknown) => typeof p === 'string') : base.pages,
    ratio: x.ratio in RATIOS ? x.ratio : base.ratio,
    updatedAt: typeof x.updatedAt === 'string' ? x.updatedAt : base.updatedAt,
  };
};

/** Draf kosong tidak disimpan: tak ada judul, deskripsi, tulisan, kode yang diubah, halaman kanvas berisi, atau tautan. Semua mode dihitung, supaya berpindah tab tidak menghilangkan pekerjaan. */
export const isBlank = (d: StudioDraft): boolean =>
  !d.title.trim() && !d.description.trim() && wordCount(d.content) === 0 && !d.youtube.trim() &&
  d.files.every((f, i) => f.content === DEFAULT_FILES[i]?.content) && d.pages.every((p) => !p);

export const loadDrafts = (storage: Pick<Storage, 'getItem'>): StudioDraft[] => {
  const read = (key: string): unknown[] => { try { const v = JSON.parse(storage.getItem(key) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const v3 = read(DRAFT_KEY).map(sanitizeDraft).filter((d): d is StudioDraft => !!d);
  if (v3.length) return v3.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return read(LEGACY_DRAFT_KEY).map(fromLegacyDraft).filter((d): d is StudioDraft => !!d).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
};

/** Menyimpan draf; mengembalikan false bila penyimpanan penuh (gambar kanvas besar bisa melewati batas 5 MB browser). */
export const saveDrafts = (storage: Pick<Storage, 'setItem'>, drafts: StudioDraft[]): boolean => {
  const list = drafts.filter((d) => !isBlank(d)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, MAX_DRAFTS);
  try { storage.setItem(DRAFT_KEY, JSON.stringify(list)); return true; } catch { return false; }
};

export const upsertDraft = (list: StudioDraft[], d: StudioDraft): StudioDraft[] => [d, ...list.filter((x) => x.id !== d.id)];

export const relativeTime = (iso: string, now = Date.now()): string => {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'baru saja';
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return `${Math.floor(s / 86400)} hari lalu`;
};

/** Jumlah objek di semua halaman kanvas (JSON Fabric). Halaman rusak dihitung 0. */
export const countObjects = (pages: string[]): number =>
  pages.reduce((n, p) => {
    if (!p) return n;
    try { const o = JSON.parse(p)?.objects; return n + (Array.isArray(o) ? o.length : 0); } catch { return n; }
  }, 0);

export const MAX_PAGES = 10;
export const PALETTE = ['#0E0E0F', '#EDEDEB', '#FFFFFF', '#FFE98A', '#C73A57', '#2B50E8', '#1E8E5A', '#F28C28'];
export const FONTS: { id: string; label: string; css: string }[] = [
  { id: 'display', label: 'Archivo', css: 'Archivo' },
  { id: 'editorial', label: 'Instrument Serif', css: 'Instrument Serif' },
  { id: 'mono', label: 'JetBrains Mono', css: 'JetBrains Mono' },
];
