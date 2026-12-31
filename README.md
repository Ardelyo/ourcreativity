<p align="center"><a href="https://ourcreativity.vercel.app"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/lukis/banner-diam.webp"><img align="top" width="100%" src="docs/lukis/banner.webp" alt="bikin bareng. OurCreativity, komunitas 3.000+ kreator dan developer muda Indonesia."></picture></a><a href="https://ourcreativity.vercel.app"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/lukis/cara-kerja-diam.webp"><img align="top" width="100%" src="docs/lukis/cara-kerja.webp" alt="Cara kerja OurCreativity. 1, pilih: gambar, tulisan, kode, atau video. 2, bikin: susun karyanya di Creation Studio dari browser. 3, kirim: sekali terbit, karya dan berkasnya langsung tersimpan. 4, rame: muncul di galeri Karya, anggota lain bisa suka dan komentar."></picture></a></p>

<p align="center">
  <a href="https://ourcreativity.vercel.app"><b>Buka situs</b></a> &nbsp;·&nbsp;
  <a href="#jalankan-di-laptopmu"><b>Mulai ngoding</b></a> &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md"><b>Cara ikut bantu</b></a> &nbsp;·&nbsp;
  <a href="https://github.com/Ardelyo/ourcreativity/discussions"><b>Diskusi</b></a> &nbsp;·&nbsp;
  <a href="#in-english"><b>In English</b></a>
</p>

**OurCreativity** itu rumah buat anak muda yang suka bikin sesuatu. Ada yang gambar, ada yang nulis, ada yang ngoding, ada yang bikin meme. Di sini karyanya dipajang, dilihat, dan dikomentari bareng.

> [!NOTE]
> Situsnya lagi ditutup sebentar dan dibuka lagi di 2027 dengan tampilan baru, **Katalog**. Kodenya tetap bisa kamu jalankan dan bantu kembangkan. Detailnya di [docs/PEMELIHARAAN.md](docs/PEMELIHARAAN.md).

## Lima divisi, satu galeri

| Divisi | Isinya |
|:---|:---|
| **Grafis** | Seni digital, UI/UX, dan ilustrasi |
| **Video** | Film pendek, motion, dan gambar bergerak lain |
| **Tulisan** | Cerita, artikel, dan jurnalisme |
| **Coding** | Aplikasi, web, dan eksperimen kode |
| **Meme** | Ya, meme juga karya |

Semua dibuat di **Creation Studio**, editor di browser buat gambar, tulisan, kode, video, dan slide.

## Jalankan di laptopmu

Butuh Node.js 20 ke atas dan proyek [Supabase](https://supabase.com).

```bash
git clone https://github.com/Ardelyo/ourcreativity.git
cd ourcreativity
npm install
cp .env.example .env    # isi dengan kredensial Supabase-mu
npm run dev             # http://localhost:3000
```

Biarkan `VITE_MAINTENANCE=0` di `.env` supaya yang terbuka situs penuhnya, bukan halaman pemeliharaan. Langkah lengkap sampai databasenya ada di [Panduan Setup](docs/SETUP.md).

| Perintah | Gunanya |
|:---|:---|
| `npm run dev` | Jalankan di laptop |
| `npm run build` | Bangun versi produksi |
| `npm run preview` | Lihat hasil build |
| `npm run lint` | Cek gaya kode |
| `npm run test` | Jalankan tes |

Dibangun dengan React 19, TypeScript, Vite 6, Tailwind CSS 3, Framer Motion, dan Supabase.

<details>
<summary><b>Isi repo</b></summary>
<br>

```text
components/    komponen, termasuk CreationStudio dan BentoGrid
pages/         halaman: Home, Karya, Tim, Profile, Admin, dan lainnya
lib/           koneksi Supabase dan alat bantu
maintenance/   halaman pemeliharaan sampai 2027
supabase/      konfigurasi dan fungsi database
docs/          dokumentasi
```

</details>

<details>
<summary><b>Semua dokumentasi</b></summary>
<br>

| Dokumen | Isinya |
|:---|:---|
| [Panduan Setup](docs/SETUP.md) | Mulai dari sini |
| [Database](docs/DATABASE.md) | Skema dan query Supabase |
| [Arsitektur](docs/ARSITEKTUR.md) | Struktur kode dan keputusan teknis |
| [Routing](docs/ROUTING.md) | Cara halaman dihubungkan |
| [Komponen](docs/KOMPONEN.md) | Panduan memakai komponen |
| [Halaman](docs/HALAMAN.md) | Detail tiap halaman |
| [Deployment](docs/PANDUAN_DEPLOYMENT.md) | Cara menerbitkan |
| [Kontribusi](docs/KONTRIBUSI.md) | Standar kode dan alur kerja |
| [Catatan Pengembang](docs/CATATAN_PENGEMBANG.md) | Catatan teknis dan TODO |
| [Master Update v5.0](docs/MASTER_UPDATE_V5.md) | Yang berubah di v5 |
| [Riwayat Versi](docs/versions/RIWAYAT_VERSI_LENGKAP.md) | Perjalanan dari awal |

</details>

## Ikut bikin

1. Fork repo ini, lalu bikin branch: `git checkout -b fitur/nama-fitur`.
2. Kerjakan, commit, dan push.
3. Buka pull request. Bacaan awalnya [CONTRIBUTING.md](./CONTRIBUTING.md).

Masih bingung mau mulai dari mana? Tanya di [Discussions](https://github.com/Ardelyo/ourcreativity/discussions). Nemu bug? Buka [issue](https://github.com/Ardelyo/ourcreativity/issues). Kalau soal keamanan, ikuti [SECURITY.md](./SECURITY.md).

**Yang mengurus:** Ardelyo (pengembang utama dan desain) dan DoctorThink (perapian kode dan dokumentasi). Semua kontributor ada di [AUTHORS.md](./AUTHORS.md), arah ke depannya di [ROADMAP.md](./ROADMAP.md), cara mengambil keputusan di [MAINTAINERS.md](./MAINTAINERS.md), dan riwayat perubahan di [CHANGELOG.md](./CHANGELOG.md).

## Boleh dipakai?

**Kodenya boleh**, buat belajar, diubah, sampai komersial. Lisensinya [MIT](LICENSE). **Nama dan logonya jangan**, supaya orang nggak bingung mana OurCreativity yang asli. Contohnya ada di [BRAND_USAGE.md](./BRAND_USAGE.md).

## In English

**OurCreativity is a community platform for young Indonesian creators**, with five divisions: graphics, video, writing, coding and memes. Members build a piece in the in-browser Creation Studio, publish it to the gallery, and get likes and comments. The public site is closed for maintenance and reopens in 2027. The code runs locally with the commands above, and [docs/SETUP.md](docs/SETUP.md) covers the Supabase setup.

<p align="center"><a href="https://github.com/Ardelyo"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/lukis/penutup-diam.webp"><img align="top" width="100%" src="docs/lukis/penutup.webp" alt="masih ada lagi. Repo Ardellio lainnya ada di bawah."></picture></a></p>

- [**Trido**](https://github.com/Ardelyo/trido): teach out loud. Papan tulis AI yang jalan pakai suara.
- [**Hidro**](https://github.com/Ardelyo/hidro-web): ngomong aja. Asisten suara buat laptop Windows.
- [**KursorIn**](https://github.com/Ardelyo/kursorin2): mouse pensiun. Kursor yang jalan pakai kepala, mata, dan tangan.
- [**repomd**](https://github.com/Ardelyo/repomd): satu repo, satu file. Seisi repo jadi satu Markdown.
- [**Halio**](https://github.com/Ardelyo/halio): eh, cek dulu. Teman cek pesan buat keluarga.

<sub>Gambarnya dilukis pakai kode Python, dibantu AI. Foto arsip: rumput oleh Alfred Stieglitz, Art Institute of Chicago.</sub>
