# Mode pemeliharaan

Mulai akhir 2026, semua halaman OurCreativity ditutup sementara dan diganti satu halaman pemberitahuan. Situs dibuka lagi di 2027 dengan tampilan Katalog.

## Membuka dan menutup situs

| `VITE_MAINTENANCE` | Hasil |
| --- | --- |
| tidak diisi atau `1` | Semua alamat menampilkan halaman pemeliharaan |
| `0` | Situs penuh kembali seperti biasa |

Untuk membuka situs lagi: di Vercel, tambahkan `VITE_MAINTENANCE=0` di Environment Variables, lalu deploy ulang. Nilainya dibaca saat build, jadi mengubah variabel tanpa deploy ulang tidak berpengaruh. Untuk mengerjakan situs penuh di komputer sendiri, isi `VITE_MAINTENANCE=0` di `.env`.

`App.tsx`, `index.html`, dan semua halaman lama tidak diubah. Saat mode ini aktif, kodenya tidak ikut dibangun. Database, akun, dan API Supabase tidak ikut dimatikan. `koding.ourcreativity.id` adalah proyek terpisah dan tidak terpengaruh.

## Berkas

| Berkas | Isi |
| --- | --- |
| `maintenance/index.html` | Semua teks halaman. Tetap terbaca tanpa JavaScript |
| `maintenance/gaya.css` | Gaya dan micro-interaction |
| `maintenance/main.ts` | Gulir, huruf, laci, saklar hemat gerak, piksel 0 jadi 1 |
| `maintenance/brankas.ts` | Brankas 3D (three.js), dimuat setelah teks tampil |
| `maintenance/karya.ts` | Mengambil karya kurasi (tag `katalog-ig`) dari Supabase |
| `maintenance/jadwal.ts` | Teks blok koding menurut tanggal, dan nama halaman yang dituju |
| `maintenance/tanda.ts` | Logo OC dan ikon tujuh edisi versi vektor |
| `maintenance/aset/brankas.webp` | Gambar cadangan bila WebGL atau JavaScript tidak ada |

## Konsep

Katalog disimpan di dalam brankas sampai 2027. Pintunya punya tujuh baut untuk tujuh edisi, gagangnya logo OC, dan cincin tahunnya bergerak dari 2026 ke 2027 saat dibuka. Pengunjung bisa memutar gagang untuk mengintip, atau menggulir sampai masuk ke tengah bola karya.

## Visi, misi, dan arah desain

**Visi:** mengembangkan jiwa kreatif anak muda Indonesia, dengan menyediakan wadah untuk berdiskusi, berkolaborasi, dan menghasilkan karya.

**Misi:** menghubungkan anak muda berbakat, memberi ruang diskusi dan kolaborasi, memajang karya anggota, mengadakan program gratis, dan mendorong anggota menguasai berbagai bidang kreatif.

**Arah desain** (tiap butir punya peraga di laci halaman):

1. **Karya jadi pusatnya.** Tampilan di sekitar karya dibuat setenang mungkin.
2. **Warna datang dari karya.** Rangka situs hanya kertas `#EDEDEB` dan tinta `#0E0E0F`. Warna lain harus berasal dari karya atau edisi.
3. **Nama kreator, bukan angka suka.** Kredit dan tautan sumber selalu ada; jumlah suka tidak dipajang.
4. **Tujuh edisi, satu rak.** Setiap edisi mendapat ruang yang sama besar.
5. **Lancar di HP kentang.** Animasi bisa dimatikan, bisa dipakai lewat keyboard, dan tetap terbaca di jaringan lambat.

Gerak dipakai untuk menjelaskan sesuatu, bukan sebagai hiasan: pintu menutup berarti situs tutup, baut berarti edisi, laci berarti isi. Tipografi hanya memakai Archivo variabel; lebar dan tebal hurufnya yang bergerak. Dibanding branch `feat/platform-katalog`, serif miring dan huruf mono tidak dipakai di sini.
