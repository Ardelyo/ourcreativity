// Menerbitkan karya dari Studio: unggah media ke bucket `works`, lalu satu INSERT ke tabel `works`.
// Status (terbit/menunggu) ditentukan trigger database, bukan klien.
import { supabase } from './supabase';
import { compressImage, createThumbnail } from './image-compression';
import { isMissingColumn } from './works';
import { StudioDraft, workTypeOf, youtubeIdOf, type WorkType } from './studio';

export interface PublishMedia {
  /** Foto atau video dari mode Unggah. */
  file?: File;
  /** Mode Kanvas: satu gambar per halaman (PNG/WebP). */
  pages?: Blob[];
}

export interface PublishCtx {
  userId: string;
  username: string;
  role: string;
  onProgress?: (percent: number, message: string) => void;
}

export interface PublishResult { id: string; status: 'pending' | 'published' | 'rejected' | string }

const rand = () => Math.random().toString(36).slice(2, 9);

const upload = async (blob: Blob, path: string, contentType: string): Promise<string> => {
  const { error } = await supabase.storage.from('works').upload(path, blob, { contentType, cacheControl: '31536000', upsert: false });
  if (error) {
    const m = error.message || '';
    if (/mime|type/i.test(m)) throw new Error('Format berkas ditolak server. Pakai JPG, PNG, WebP, GIF, AVIF, MP4, WebM, atau MOV.');
    if (/size|exceed|too large|payload/i.test(m)) throw new Error('Berkas terlalu besar untuk server (maksimal 50 MB).');
    if (/policy|permission|row-level/i.test(m)) throw new Error('Akunmu belum boleh mengunggah. Coba keluar lalu masuk lagi.');
    throw new Error(`Gagal mengunggah: ${m}`);
  }
  return supabase.storage.from('works').getPublicUrl(path).data.publicUrl;
};

/** Gambar diam dari frame video, lewat <video> dan <canvas> bawaan browser (tanpa ffmpeg). Mengembalikan null bila gagal. */
export const videoPoster = (file: File, atSecond = 1): Promise<Blob | null> =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'metadata'; v.src = url;
    const done = (b: Blob | null) => { URL.revokeObjectURL(url); resolve(b); };
    const timer = setTimeout(() => done(null), 8000);
    v.onerror = () => { clearTimeout(timer); done(null); };
    v.onloadedmetadata = () => { v.currentTime = Math.min(atSecond, Math.max(0, (v.duration || 1) / 2)); };
    v.onseeked = () => {
      clearTimeout(timer);
      const w = Math.min(640, v.videoWidth || 640);
      const h = Math.round(w * ((v.videoHeight || 360) / (v.videoWidth || 640)));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d')?.drawImage(v, 0, 0, w, h);
      c.toBlob((b) => done(b), 'image/webp', 0.8);
    };
  });

export const publishWork = async (d: StudioDraft, media: PublishMedia, ctx: PublishCtx): Promise<PublishResult> => {
  const say = ctx.onProgress ?? (() => undefined);
  const base = `${ctx.userId}`;
  const stamp = `${Date.now()}_${rand()}`;

  let imageUrl: string | null = null;
  let thumbUrl: string | null = null;
  let slides: { id: string; type: 'image'; content: string; order: number }[] | null = null;
  let content: string | null = null;
  let codeLanguage: string | null = null;
  const yt = d.mode === 'unggah' && !media.file ? youtubeIdOf(d.youtube) : null;
  const kind = media.file ? (media.file.type.startsWith('video/') ? 'video' : 'image') : yt ? 'youtube' : 'none';
  const type: WorkType = workTypeOf(d, { kind });

  say(8, 'Menyiapkan karya…');
  if (d.mode === 'tulis') {
    content = d.content;
  } else if (d.mode === 'kode') {
    content = JSON.stringify(d.files);
    codeLanguage = 'html';
  } else if (d.mode === 'kanvas') {
    const pages = media.pages ?? [];
    if (!pages.length) throw new Error('Kanvas kosong.');
    const urls: string[] = [];
    for (let i = 0; i < pages.length; i++) {
      say(15 + Math.round((i / pages.length) * 60), pages.length > 1 ? `Mengunggah halaman ${i + 1} dari ${pages.length}…` : 'Mengunggah gambar…');
      urls.push(await upload(pages[i], `${base}/kanvas/${stamp}_${i}.webp`, 'image/webp'));
    }
    imageUrl = urls[0];
    thumbUrl = urls[0];
    if (urls.length > 1) slides = urls.map((u, i) => ({ id: `${stamp}_${i}`, type: 'image', content: u, order: i }));
  } else if (media.file && kind === 'image') {
    say(15, 'Mengoptimalkan gambar…');
    const main = await compressImage(media.file);
    const thumb = await createThumbnail(media.file);
    say(40, 'Mengunggah gambar…');
    imageUrl = await upload(main, `${base}/foto/${stamp}.webp`, 'image/webp');
    thumbUrl = await upload(thumb, `${base}/foto/${stamp}_t.webp`, 'image/webp');
  } else if (media.file && kind === 'video') {
    say(12, 'Mengambil gambar sampul…');
    const poster = await videoPoster(media.file);
    say(25, 'Mengunggah video…');
    const ext = media.file.type === 'video/webm' ? 'webm' : media.file.type === 'video/quicktime' ? 'mov' : 'mp4';
    imageUrl = await upload(media.file, `${base}/video/${stamp}.${ext}`, media.file.type);
    if (poster) thumbUrl = await upload(poster, `${base}/video/${stamp}_p.webp`, 'image/webp');
  } else if (yt) {
    content = d.youtube.trim();
    imageUrl = `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`;
    thumbUrl = imageUrl;
  } else {
    throw new Error('Pilih foto atau video, atau tempel tautan YouTube.');
  }

  say(88, 'Menyimpan karya…');
  const payload = {
    title: d.title.trim(),
    description: d.description.trim() || null,
    image_url: imageUrl,
    thumbnail_url: thumbUrl,
    author: ctx.username,
    author_id: ctx.userId,
    profile_id: ctx.userId,
    role: ctx.role,
    division: d.division,
    type,
    tags: d.tags,
    content,
    code_language: codeLanguage,
    slides,
    updated_at: new Date().toISOString(),
  };
  let res = await supabase.from('works').insert([payload]).select('id, status').single();
  // Sebelum migrasi moderasi diterapkan, kolom `status` belum ada: karya langsung terbit seperti dulu.
  if (res.error && isMissingColumn(res.error)) res = (await supabase.from('works').insert([payload]).select('id').single()) as typeof res;
  if (res.error) throw new Error(`Gagal menyimpan karya: ${res.error.message}`);
  say(100, 'Selesai');
  return { id: res.data.id, status: (res.data as { status?: string }).status ?? 'published' };
};
