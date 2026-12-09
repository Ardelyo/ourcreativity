# Rencana Platform Katalog (v6.1)

Tujuan: anggota bisa mendaftar, mengunggah, dan memakai situs sebagai portofolio, dengan karya yang tampil aman di Katalog.
Disusun dari audit PR #104 (Katalog v6.0). Dokumen ini mencatat temuan, apa yang sudah dikerjakan, dan sisanya.

## Temuan audit

| # | Temuan | Status |
|---|---|---|
| A1 | Karya dari akun mana pun langsung tampil di katalog publik (tanpa status, `SELECT USING (true)`) | Selesai: `works.status`, trigger, policy |
| A2 | Bucket `works` menerima semua tipe berkas (`allowed_mime_types` NULL) | Selesai di migrasi; **cek hasilnya di produksi** |
| A3 | Studio, Profil, Pengaturan, Admin masih tema gelap lama | Selesai (v6.2): semua halaman bertema Katalog |
| A4 | Karya tulisan dan kode tidak punya halaman detail di Katalog | Selesai: `/karya/:id` |
| A5 | Katalog menyembunyikan suka/komentar, Profil lama masih memakainya | Selesai dengan memilih satu sisi (tanpa fitur sosial); keputusan produk di bawah |
| A6 | Admin hanya bisa menghapus setelah tayang, dengan `confirm()` Inggris | Selesai: antrean, setujui/tolak, dialog Indonesia, peran moderator |
| A7 | Menu HP tanpa tautan Studio; `/gabung` tanpa langkah akun | Selesai |
| A8 | Judul impor bernomor, batas 240 karya, versi 5.0.0, ROADMAP usang, logo 162x90 | Sebagian: batas, versi. Sisanya di bawah |
| A9 | Studio hanya menerima gambar lewat berkas (video hanya tautan YouTube) | Selesai (v6.2): video berkas sampai 50 MB |
| A10 | Anggota tidak bisa menghapus karyanya sendiri | Selesai |
| A11 | Modal edit karya lama menulis divisi yang tidak dikenal Katalog (`web-design`, `graphic`) sehingga karya salah edisi | Selesai: `EditWorkDialog` |
| A12 | Daftar memanggil `ui-avatars.com` dengan username (kebocoran kecil ke pihak ketiga); `alert()` saat butuh verifikasi email | Selesai (v6.2) |

## Urutan rilis (penting)

1. Terapkan `supabase/migrations/20261209_works_moderation.sql` di **cabang/staging Supabase** dulu. Cek: `select status, count(*) from works group by 1` (semua `published`), dan bucket `works` memuat daftar mime.
2. Terapkan di produksi. Frontend lama tetap jalan (karya lama semua `published`).
3. Deploy frontend ini. Bila migrasi belum diterapkan, `useWorks` jatuh kembali ke kueri tanpa filter status; fitur moderasi baru baru aktif setelah migrasi.
4. Skrip `tools/import_works.mjs` mengirim `status: 'published'` bila kolomnya ada.
5. Tetapkan akun moderator: `update profiles set role = 'moderator' where username = '...'`.

Rollback: blok `Rollback` di kepala berkas migrasi mengembalikan semua policy, trigger, tabel, kolom, dan mime bucket. Frontend: revert merge commit.

## Keputusan produk (default yang dipakai, ubah bila perlu)

1. **Moderasi:** anggota yang sudah disetujui (`is_approved`) langsung terbit; akun baru menunggu. Alternatif: semua menunggu, atau semua langsung tayang dengan laporan.
2. **Fitur sosial:** tidak ada suka/komentar/ikuti di tampilan baru. Tabel `likes`, `comments`, `follows` tetap ada (data tidak dihapus).
3. **Karya kurasi Instagram:** tetap bersama karya anggota, ditandai "Dipilih pengurus. Hak cipta tetap milik kreatornya", kredit menaut ke Instagram.
4. **Siapa moderator dan seberapa cepat meninjau:** belum ditetapkan.

## Sisa pekerjaan

- [ ] **Judul karya impor** ("Karya 001"): alatnya siap (`tools/retitle_works.mjs`, CSV `link,judul`, simulasi dulu), tetapi isi CSV (caption asli tiap post) harus disusun pengurus.
- [ ] **Tinjau halaman /aturan** (`pages/Aturan.tsx`): ditulis sebagai ringkasan sehari-hari, bukan nasihat hukum. `TERMS_OF_SERVICE.md` dan `PRIVACY.md` lama berbahasa Inggris dan sudah usang ("fitur unggah masih dikembangkan"); ganti atau hapus.
- [ ] Logo vektor atau resolusi tinggi; ikon edisi Ilustrasi.
- [ ] Kebijakan izin karya kurasi: cara menghubungi kreator dan menarik karya (sekarang lewat Kotak Surat).
- [ ] Uji di HP kelas menengah: FPS bola, dan bundel Studio per mode (CodeMirror 197 kB gzip, TipTap 125 kB gzip, Fabric dimuat saat Kanvas dibuka).
- [ ] Notifikasi ke pembuat saat karya disetujui atau ditolak (sekarang terlihat di Profil dan halaman karya).
- [ ] Studio: batas simpan draf Kanvas di localStorage (5 MB; gambar besar di kanvas bisa penuh, sudah ada pesan). Pertimbangkan IndexedDB.
- [ ] Studio: kompresi video di browser (WebCodecs/Mediabunny) bila anggota sering memiliki video >50 MB; sekarang diarahkan ke YouTube.
- [ ] Font kanvas (Archivo, Instrument Serif, JetBrains Mono) dimuat dari Google Fonts seperti situs lain; tanpa jaringan, kanvas memakai huruf cadangan. Pertimbangkan hosting font sendiri.
- [ ] Pengaturan: username masih bisa diubah (karya menyimpan nama penulis sebagai teks); pertimbangkan dikunci. Sakelar "Preferensi" baru tersimpan di perangkat dan belum dibaca apa pun.
- [ ] Admin: "Cabut admin" mengubah peran jadi member sehingga moderator yang pernah dijadikan admin kehilangan peran moderator; hapus pengguna hanya menghapus baris profil, bukan akun auth.

## Cara menguji

- `npm test` (unit), `npm run test:db` (32 skenario RLS di Postgres PGlite), `tools/smoke_ui.py`, `tools/xss_smoke.py`, `tools/flows_ui.py`, `tools/flows_platform.py`, `tools/flows_studio.py` (butuh `dist/` dari build dengan `VITE_SUPABASE_URL=https://example.supabase.co` dan `TEST_SUPABASE_REF=example`; jangan ada `VITE_DEMO_WORKS=1` di `.env.local` saat membangun). Semua jalan di CI.
- Yang **tidak** tercakup uji otomatis: perilaku Supabase sungguhan (Auth, Storage, PostgREST) dan performa di perangkat nyata. Uji manual di staging sebelum produksi.
