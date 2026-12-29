import path from 'path';
import { readFileSync } from 'fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Mode pemeliharaan: seluruh situs diganti satu halaman statis (folder maintenance/).
// Aktif secara bawaan. Untuk membuka situs lagi, set VITE_MAINTENANCE=0 di Vercel lalu deploy ulang.
// index.html, App.tsx, dan semua halaman lama tidak disentuh; saat mode ini aktif, kodenya tidak ikut dibangun.
const halamanPemeliharaan = (): Plugin => ({
  name: 'halaman-pemeliharaan',
  transformIndexHtml: {
    order: 'pre',
    handler: () => readFileSync(path.resolve(__dirname, 'maintenance/index.html'), 'utf8'),
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const pemeliharaan = env.VITE_MAINTENANCE !== '0';
  return {
    server: {
      port: 3000,
      strictPort: false, // Pake port laen kalo 3000 lagi dipake
      host: '0.0.0.0',
    },
    plugins: [react(), ...(pemeliharaan ? [halamanPemeliharaan()] : [])],
    define: {
      // GEMINI_API_KEY dihapus demi keamanan - private key gak boleh bocor ke client
      // Cuma variabel dot-env yang depannya VITE_ yang boleh dipake di kode client
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: pemeliharaan ? undefined : {
            vendor: ['react', 'react-dom'],
            router: ['react-router-dom'],
            animations: ['framer-motion', 'gsap'],
            icons: ['lucide-react'],
            supabase: ['@supabase/supabase-js'],
            ui: ['clsx', 'tailwind-merge'],
          }
        }
      }
    }
  };
});
