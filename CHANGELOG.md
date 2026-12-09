# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Belum dirilis]

### Studio baru dan seluruh situs bertema Katalog (v6.2)

- **Studio ditulis ulang** (`/studio`), satu ruang kerja untuk empat jenis karya, dengan satu draf yang menyimpan semuanya (pindah tab tidak menghilangkan pekerjaan):
  - **Tulis:** TipTap dengan gaya baca yang sama seperti halaman karya, hitung kata dan waktu baca.
  - **Kode:** CodeMirror 6 (MIT; jauh lebih ringan dan ramah sentuh dibanding Monaco), berkas HTML/CSS/JS, hasil langsung di iframe tersandbox. Di HP: tab Kode dan Hasil.
  - **Kanvas:** Fabric.js (MIT) untuk poster, ilustrasi, meme, dan slide: teks, bentuk, gambar, pensil, warna, urung/ulang, urutan lapisan, sampai 10 halaman, rasio 1:1, 4:5, 9:16, 16:9, templat Poster/Kutipan/Meme, diekspor WebP resolusi penuh.
  - **Unggah:** foto, **video berkas (sampai 50 MB, kini didukung)**, atau tautan YouTube. Tipe dan ukuran dicek sebelum mengunggah sesuai allowlist bucket; sampul video diambil di browser tanpa ffmpeg.
  - Draf otomatis di perangkat, daftar draf, draf lama (v2) dimigrasi, peringatan sebelum menutup, Ctrl+S, daftar kesiapan terbit yang hidup, dialog terbit dengan kemajuan dan pesan galat yang jelas (draf tetap aman), tanpa `alert()`.
  - Editor berat dimuat saat dibutuhkan (kode Studio 85 kB; CodeMirror, TipTap, Fabric dimuat per mode).
- **Admin dan Pengaturan bertema Katalog:** rel samping/menu lembar HP, dasbor dengan angka besar (panel "Status Server" palsu dan "+100%" dihapus), tabel pengguna yang menumpuk di HP, pengumuman dengan sakelar "Tampilkan di situs", semua konfirmasi lewat dialog bersama. Pengaturan: Profil, Akun, Preferensi.
- **Seluruh situs satu kerangka:** nav dan footer gelap lama dihapus; `Studio` dan `Admin` membawa kerangkanya sendiri.
- **Sistem gerak bersama** di `index.css` (`oc-fade-up`, `oc-press`, `oc-lift`, `oc-fill`, dialog muncul/lembar bawah), semua menghormati `prefers-reduced-motion`; komponen `Dialog` (fokus terkunci, Esc, lembar bawah di HP), `Button`, `Tag`, `Rise`.
- **Karya tulisan dan kode kini tampil di bola, peta, dan galeri** sebagai kartu tipografi (`lib/typoCard.ts`).
- **Daftar:** persetujuan Aturan Komunitas wajib (dicatat di metadata akun) dan halaman baru **/aturan** (bahasa Indonesia, ditaut dari footer); tidak lagi memanggil ui-avatars.com.
- `tools/retitle_works.mjs`: mengganti judul impor bernomor ("Karya 001") dari CSV buatan pengurus (simulasi dulu).
- **Perbaikan:** crash editor tulisan saat memuat ulang dengan draf tersimpan, dan rantai pembaruan React (#185) pada ketikan cepat, keduanya ditemukan uji alur dan diperbaiki.
- **Dihapus:** Studio lama (`components/CreationStudio`, 4.200 baris), `Navbar`, `Footer`, `MediaUploader`, `useMediaUpload`, kompresi video ffmpeg; dependensi `@ffmpeg/*`, `@monaco-editor/react`, `html2canvas`, `embla-carousel-react`, dan tiga ekstensi TipTap yang tak terpakai.
- **Uji:** `tools/flows_studio.py` (alur Studio, 51 pemeriksaan, termasuk HP), unit `lib/studio.ts`, `lib/typoCard.ts`, dan CSV. `tools/platform_mock.py` memisahkan data uji bersama.

### Platform Katalog (v6.1): moderasi, halaman karya, dan akun bertema Katalog

**Migrasi database wajib** [`20261209_works_moderation.sql`](supabase/migrations/20261209_works_moderation.sql) (belum diterapkan di produksi; terapkan di cabang/staging dulu, lalu produksi SEBELUM deploy frontend ini, lihat docs/RENCANA_PLATFORM.md).

- **Moderasi:** `works.status` (`pending`, `published`, `rejected`). Anggota yang sudah disetujui langsung terbit; akun baru menunggu pengurus. Status ditentukan trigger di server, bukan klien. Publik hanya melihat karya terbit; pemilik melihat semua karyanya; admin dan moderator melihat semuanya. Karya yang ditolak kembali ke antrean bila diedit.
- **Peran moderator** (`profiles.role = 'moderator'`): hanya antrean konten dan laporan, tanpa hapus dan tanpa menu admin lain.
- **Laporan karya:** tabel `work_reports`, tombol Laporkan di halaman karya (satu laporan per orang per karya).
- **Hapus karya sendiri** (sebelumnya hanya admin yang bisa).
- **Keamanan:** bucket `works` dibatasi ke gambar dan video (sebelumnya semua tipe berkas termasuk HTML/SVG).
- **Halaman karya** `/karya/:id`: tulisan terbaca penuh (disanitasi), kode berjalan di iframe tersandbox, video (YouTube nocookie atau berkas), carousel slide, kredit kurasi, bagikan, hapus, laporkan. Lightbox menaut ke sana.
- **Antrean moderasi** di Admin: tab Menunggu, Laporan, Semua karya; setujui atau tolak dengan catatan; dialog hapus berbahasa Indonesia.
- **Login, Daftar, Profil** bertema Katalog. Galat auth dalam bahasa Indonesia, validasi username (huruf kecil, angka, titik, garis bawah, 3 sampai 24 karakter), tanpa `alert()`. Profil menjadi portofolio: filter edisi, lencana Menunggu/Ditolak, Edit untuk pemilik.
- **Studio:** setelah publikasi, akun baru diberi tahu karyanya menunggu dan dibawa ke halaman karyanya. Menawarkan Fotografi dan Ilustrasi.
- **Perbaikan bug:** modal edit karya lama menulis nilai divisi (`web-design`, `graphic`) yang tidak dikenal Katalog sehingga karya yang diedit salah masuk edisi. Digantikan `EditWorkDialog` dengan satu daftar edisi (`DIVISI_OPTIONS`).
- Katalog memuat sampai 2.000 karya dengan paginasi (sebelumnya terpotong di 240). `useWorks` menyaring `status = 'published'` secara eksplisit dan jatuh kembali ke kueri lama bila migrasi belum diterapkan.
- Menu HP punya tautan Unggah karya; `/gabung` menambah langkah buat akun. Versi 6.1.0.
- **Uji:** `npm run test:db` menjalankan 32 skenario RLS di Postgres sungguhan (PGlite, tanpa jaringan); `tools/flows_platform.py` menambah alur detail karya, laporan, moderasi, Studio, Login, Daftar, Profil. Keduanya masuk CI. Mock Supabase dipisah ke `tools/supa_mock.py`.
- **Dihapus:** Profile.tsx lama, EditWorkModal, ImmersiveDetailView, ShareModal, KaryaCard.
- **Belum:** Studio, Pengaturan, dan Admin masih bertema gelap lama. Fitur suka, komentar, dan ikuti tidak ditampilkan lagi. Detail di [docs/RENCANA_PLATFORM.md](docs/RENCANA_PLATFORM.md).

---

## [6.0 sebelum dirilis]

### Desain modernis untuk Home dan Katalog Karya

- **Home** ditulis ulang: hero globe karya yang bisa diputar, ticker akun, daftar tujuh edisi dengan pratinjau yang mengikuti kursor, tabel program, dan ajakan gabung.
- **Karya** (`/karya`) kini katalog dengan globe 2D tanpa dependensi (zoom, inersia, riak saat hover, morf ke peta tanpa ujung), tampilan Daftar dan Galeri, filter edisi (`?edisi=`), pencarian kreator, dan lightbox yang bisa dioperasikan lewat keyboard.
- **Intro landing:** bola karya memenuhi layar dengan penghitung muat, lalu mendarat ke posisi header. Sekali per pemuatan halaman, bisa dilewati, dan dimatikan saat gerak berkurang.
- **Scrolly:** pernyataan yang menyala kata demi kata dengan gambar sebaris, trek edisi horizontal yang disematkan dengan paralaks, baris karya yang digerakkan gulir, bola yang bereaksi pada gulir, garis progres gulir, dan navigasi yang sembunyi saat gulir turun.
- Fitur sosial (suka, komentar) tidak ditampilkan di halaman baru.
- Micro-interaction: judul naik huruf demi huruf, tombol magnetik, kursor kustom dengan label, ticker yang miring mengikuti gulir, wordmark footer yang bereaksi pada kursor, dan reveal saat gulir. Semuanya menghormati `prefers-reduced-motion`.
- Mode demo lokal lewat `VITE_DEMO_WORKS=1` (lihat docs/DESAIN_MODERNIS.md). `public/demo/` masuk `.gitignore`.
- Modul murni `lib/globe.ts` dan `lib/works.ts` dengan uji unit. Logo dan ikon di `public/brand/` diekstrak dari header Instagram @ourcreativity.ofc.
- Font baru: Archivo (variabel), Instrument Serif, JetBrains Mono.
- **Zoom semantik** di Bola dan Peta: graticule dan titik edisi saat jauh, gambar resolusi tinggi dan nomor katalog saat dekat; cubit, klik ganda, tombol − +, riak klik, napas, dan paralaks kursor.
- **Data nyata:** 165 karya kurasi Instagram diimpor ke Supabase produksi lewat `tools/import_works.mjs` (tag `katalog-ig`, kredit dan tautan sumber).
- **Navigasi:** rute `/edisi` dan `/edisi/:key`, halaman 404 sungguhan, footer peta situs.
- **Halaman konten** Tim, Info, Kotak Surat bertema Katalog; halaman baru `/cerita`, `/pengumuman`, `/gabung`.
- **Dihapus dan dialihkan:** halaman Divisi, Karya arsip, Story, Announcement, Gate, V5 Launch (redirect ke halaman baru), serta komponen yang tak terpakai. Halaman akun (login, studio, profil, admin) masih bertema lama.
- Dokumentasi: [docs/DESAIN_MODERNIS.md](docs/DESAIN_MODERNIS.md).

---

## [5.0.0] - 2025-11-01

### 🎨 Revolution Edition — Complete Design Overhaul

This release marks a transformative redesign of OurCreativity with the implementation of the **Luminous Design** philosophy. Every visual element, interaction pattern, and user experience has been reimagined for a premium, fluid, and futuristic feel.

**See detailed release notes:** [v5.0.0 Release Details](docs/versions/v5.0.md)

#### Added

- **Creation Studio v2** — All-in-one multi-mode editor:
  - Text editor dengan Tiptap rich formatting
  - Code IDE dengan Monaco editor (multi-file support)
  - Visual builder dengan drag-and-drop slides
  - Video upload dengan 50MB validation
  - Website embed mode (YouTube/Vimeo/external sites)
  - Document upload support
- **Storage Optimization System** — Client-side WebP compression (90%+ reduction)
  - browser-image-compression integration
  - Automatic WebP conversion (<800KB target)
  - Video size validation (50MB limit)
  - Smart draft auto-save (debounced, change-detected)
- **Mobile UX Overhaul** — Complete reorganization:
  - Global safe-area handling (notch/home bar)
  - Keyboard-aware UI (toolbar positioning)
  - Touch-optimized controls (min 44×44px)
  - Contextual action dock per mode
- **Luminous Design System** — New design language with deep dark backgrounds, glowing accents, and atmospheric lighting
- **Glassmorphism UI** — Premium glass effects pada cards, modals, navigation
- **Hero Section Redesign** — Aurora-inspired gradient backgrounds with smooth mesh animations
- **Enhanced Animations** — Framer Motion choreography for fluid transitions and interactions
- **Improved Typography** — Refined hierarchy using Inter and Playfair Display with optimal readability
- **Dynamic Island Navigation** — Smooth, contextual navigation yang beradaptasi dengan status
- **Draft Management** — Smart auto-save dengan mode-specific drafts
- **Error Boundaries** — User-friendly error handling dengan retry functionality
- **Responsive Excellence** — Optimized layouts for desktop, tablet, and mobile devices

#### Changed

- Complete overhaul of color palette for the Luminous era
- Updated component styling with glass morphism effects
- Refined spacing and sizing scales
- Improved motion and easing functions across interactions
- Enhanced accessibility with better color contrast ratios

#### Technical Improvements

- Lighthouse scores improved to 96/100
- Optimized rendering performance
- Enhanced CSS-in-JS efficiency
- Better code splitting and lazy loading

---

## [4.x.x] - 2025-08-01 to 2025-10-31

Previous releases in the Evolution era. See [Full Version History](docs/versions/RIWAYAT_VERSI_LENGKAP.md) for comprehensive details.

---

## Legend

- **🎨** — Design/UI changes
- **✨** — New features
- **🐛** — Bug fixes
- **📚** — Documentation updates
- **🚀** — Performance improvements
- **💥** — Breaking changes
- **🔐** — Security fixes

---

## Versioning Policy

- **Major** (X.0.0) — Breaking changes or significant redesigns
- **Minor** (0.X.0) — New features and non-breaking additions
- **Patch** (0.0.X) — Bug fixes and documentation updates

---

## For More Information

- **Current Release Details:** [Release v5.0.0](docs/versions/v5.0.md)
- **Full Version Archive:** [Complete Version History](docs/versions/RIWAYAT_VERSI_LENGKAP.md)
- **Future Plans:** [Roadmap](./ROADMAP.md)
- **Contributors:** [Authors & Contributors](./AUTHORS.md)

---

<div align="center">

**OurCreativity** — Built with ❤️ and ☕

*Merangkai Imajinasi, Menghidupkan Karya.*

</div>
