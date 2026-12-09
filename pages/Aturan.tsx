import React from 'react';
import { Link } from 'react-router-dom';
import { Reveal } from '../components/modern/Reveal';
import { Em, PageHeader, PAGE_X } from '../components/modern/ui';

const SECTIONS: { n: string; title: string; body: React.ReactNode }[] = [
  {
    n: '01', title: 'Karyamu tetap milikmu',
    body: <>Karya yang kamu unggah tetap milikmu. Dengan menerbitkannya, kamu mengizinkan OurCreativity menampilkannya di situs ini (Katalog, halaman karya, profilmu) dan, dengan kredit namamu, di media komunitas. Unggah hanya karya buatanmu sendiri atau yang kamu punya izin memakainya. Menjiplak karya orang lain tidak diterima.</>,
  },
  {
    n: '02', title: 'Yang tidak boleh diunggah',
    body: <>Plagiat; ujaran kebencian, pelecehan, atau perundungan; konten seksual eksplisit atau kekerasan grafis; data pribadi orang lain tanpa izin mereka; spam; dan kode yang dimaksudkan merusak atau mencuri data. Karya kode berjalan di kotak terisolasi, dan mencoba keluar darinya melanggar aturan ini.</>,
  },
  {
    n: '03', title: 'Peninjauan oleh pengurus',
    body: <>Karya dari akun baru ditinjau pengurus sebelum tampil di Katalog; sebelum itu hanya kamu yang melihatnya. Setelah akunmu disetujui, karya berikutnya langsung terbit. Anggota bisa melaporkan karya yang melanggar. Pengurus dapat menolak, menyembunyikan, atau menghapus karya yang melanggar aturan, dan akan memberi catatan bila karyamu ditolak. Kamu bisa mengedit atau menghapus karyamu sendiri kapan saja.</>,
  },
  {
    n: '04', title: 'Data yang kami simpan',
    body: <>Email (untuk masuk, tidak ditampilkan), username, serta foto, bio, dan website yang kamu isi sendiri (tampil di profil publikmu). Karya yang kamu terbitkan juga disimpan. Draf di Studio hanya tersimpan di perangkatmu sampai kamu menerbitkannya. Kami tidak menjual datamu. Situs memakai layanan pihak ketiga untuk hosting (Vercel), database dan penyimpanan berkas (Supabase), dan font (Google Fonts).</>,
  },
  {
    n: '05', title: 'Karya kurasi dari Instagram',
    body: <>Sebagian karya di Katalog adalah hasil kurasi dari akun Instagram komunitas, ditandai dengan kredit dan tautan ke sumbernya. Hak ciptanya milik kreatornya. Kalau karyamu ada di sana dan kamu ingin kreditnya diperbaiki atau karyanya ditarik, hubungi kami lewat <Link to="/kotak-surat" className="border-b border-[#0E0E0F]">Kotak Surat</Link> dan akan kami tindak lanjuti.</>,
  },
  {
    n: '06', title: 'Menghapus akun dan data',
    body: <>Karya bisa kamu hapus sendiri. Untuk menghapus akun beserta datanya, kirim permintaan lewat <Link to="/kotak-surat" className="border-b border-[#0E0E0F]">Kotak Surat</Link>.</>,
  },
  {
    n: '07', title: 'Perubahan aturan',
    body: <>Aturan ini bisa berubah seiring komunitas berkembang. Perubahan penting akan diumumkan di halaman Pengumuman.</>,
  },
];

// /aturan: aturan komunitas dan ringkasan privasi dalam bahasa sehari-hari, ditautkan dari formulir Daftar.
const Aturan: React.FC = () => (
  <>
    <PageHeader
      label="(Aturan) Diperbarui 9 Desember 2026"
      title={<>Aturan main, <Em>singkat saja.</Em></>}
      lede="Dengan membuat akun dan mengunggah karya, kamu setuju dengan hal-hal berikut. Kami menulisnya sependek mungkin supaya benar-benar terbaca."
    />
    <section className={`${PAGE_X} pb-[clamp(48px,8vw,110px)]`}>
      <ol className="mx-auto max-w-[860px]">
        {SECTIONS.map((s, i) => (
          <Reveal as="li" key={s.n} delay={Math.min(i, 6) * 40} className="grid gap-x-8 gap-y-2 border-t border-[#0E0E0F] py-7 md:grid-cols-[4rem_minmax(0,1fr)]">
            <span className="font-mono text-[11px] text-[#8A8A8F]">{s.n}</span>
            <div>
              <h2 className="font-display text-[clamp(1.4rem,2.6vw,2rem)] font-bold leading-tight tracking-[-0.03em]">{s.title}</h2>
              <p className="mt-3 max-w-[64ch] font-sans text-[15px] leading-relaxed text-[#2B2B2E]">{s.body}</p>
            </div>
          </Reveal>
        ))}
      </ol>
    </section>
  </>
);

export default Aturan;
