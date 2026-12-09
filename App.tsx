import React, { useState, useEffect, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { ModernNav } from './components/modern/ModernNav';
import { ModernFooter } from './components/modern/ModernFooter';
import { Cursor } from './components/modern/Cursor';
import { ScrollProgress } from './components/modern/ScrollProgress';
import { LoadingMark } from './components/modern/ui';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './components/AuthProvider';
// Halaman yang dimuat secara eager
import { Home } from './pages/Home';
import { Login } from './pages/Auth/Login';
import { Register } from './pages/Auth/Register';

// Halaman yang dimuat secara lazy (biar enteng pas buka awal)
const KaryaGaleri = React.lazy(() => import('./pages/KaryaGaleri'));
const KaryaDetail = React.lazy(() => import('./pages/KaryaDetail'));
const EdisiIndex = React.lazy(() => import('./pages/Edisi').then(module => ({ default: module.EdisiIndex })));
const EdisiDetail = React.lazy(() => import('./pages/Edisi').then(module => ({ default: module.EdisiDetail })));
const NotFound = React.lazy(() => import('./pages/NotFound'));
const Tim = React.lazy(() => import('./pages/Tim').then(module => ({ default: module.Tim })));
const Info = React.lazy(() => import('./pages/Info').then(module => ({ default: module.Info })));
const Cerita = React.lazy(() => import('./pages/Cerita'));
const Aturan = React.lazy(() => import('./pages/Aturan'));
const Pengumuman = React.lazy(() => import('./pages/Pengumuman'));
const Gabung = React.lazy(() => import('./pages/Gabung'));
const Studio = React.lazy(() => import('./pages/Studio').then(module => ({ default: module.Studio })));
const Settings = React.lazy(() => import('./pages/Settings').then(module => ({ default: module.Settings })));
const Profil = React.lazy(() => import('./pages/Profil'));


import { MotionPage } from './components/MotionPage';

// Komponen Admin
import { AdminGuard } from './components/AdminGuard';
import { AdminLayout } from './components/AdminLayout';
const AdminDashboard = React.lazy(() => import('./pages/Admin/Dashboard').then(module => ({ default: module.Dashboard })));
const AdminUsers = React.lazy(() => import('./pages/Admin/Users').then(module => ({ default: module.Users })));
const AdminContent = React.lazy(() => import('./pages/Admin/Content').then(module => ({ default: module.Content })));
const AdminAnnouncements = React.lazy(() => import('./pages/Admin/Announcements').then(module => ({ default: module.Announcements })));
const AdminSettings = React.lazy(() => import('./pages/Admin/Settings').then(module => ({ default: module.Settings })));

// Moderator tidak punya dasbor: langsung ke antrean konten.
const AdminHome = () => {
  const { profile } = useAuth();
  return profile?.role === 'admin' ? <AdminDashboard /> : <Navigate to="/admin/content" replace />;
};

import { LoadingTimeoutProvider, useLoadingStatus } from './components/LoadingTimeoutProvider';
import { SystemLogProvider } from './components/SystemLogProvider';

// Ini buat ngecek apa ada suspense yang lagi loading secara global
const GlobalLoadingTracker = () => {
  const { setIsLoading } = useLoadingStatus();

  useEffect(() => {
    // Karena kita pake Suspense di AnimatedRoutes, kita bisa deteksi kalo render keputus
    // Tapi karena Suspense fallback itu pasif, kita pancing lewat mounting 
    setIsLoading(true);
    return () => setIsLoading(false);
  }, [setIsLoading]);

  return null;
};

const Loading = () => {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
      <GlobalLoadingTracker />
      <LoadingMark />
    </div>
  );
};

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

// ... imports
const KotakSurat = React.lazy(() => import('./pages/KotakSurat').then(module => ({ default: module.KotakSurat })));

// ... existing lazy imports

const AnimatedRoutes = () => {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <div className="w-full">
        <ErrorBoundary>
          <Suspense fallback={<Loading />}>
            <Routes location={location}>
              <Route path="/" element={<MotionPage><Home /></MotionPage>} />
              <Route path="/login" element={<MotionPage><Login /></MotionPage>} />
              <Route path="/register" element={<MotionPage><Register /></MotionPage>} />
              <Route path="/karya" element={<MotionPage><KaryaGaleri /></MotionPage>} />
              <Route path="/karya/arsip" element={<Navigate to="/karya" replace />} />
              <Route path="/karya/:id" element={<MotionPage><KaryaDetail /></MotionPage>} />
              <Route path="/edisi" element={<MotionPage><EdisiIndex /></MotionPage>} />
              <Route path="/edisi/:key" element={<MotionPage><EdisiDetail /></MotionPage>} />
              <Route path="/tim" element={<MotionPage><Tim /></MotionPage>} />
              <Route path="/info" element={<MotionPage><Info /></MotionPage>} />
              <Route path="/kotak-surat" element={<MotionPage><KotakSurat /></MotionPage>} />
              <Route path="/cerita" element={<MotionPage><Cerita /></MotionPage>} />
              <Route path="/pengumuman" element={<MotionPage><Pengumuman /></MotionPage>} />
              <Route path="/gabung" element={<MotionPage><Gabung /></MotionPage>} />
              <Route path="/aturan" element={<MotionPage><Aturan /></MotionPage>} />
              {/* Alamat lama dialihkan, bukan 404. */}
              <Route path="/story" element={<Navigate to="/cerita" replace />} />
              <Route path="/announcement" element={<Navigate to="/pengumuman" replace />} />
              <Route path="/v5-launch" element={<Navigate to="/gabung" replace />} />
              <Route path="/gate" element={<Navigate to="/gabung" replace />} />
              {/* Halaman Divisi lama dilebur ke profil edisi baru. */}
              <Route path="/division/graphics" element={<Navigate to="/edisi/grafis" replace />} />
              <Route path="/division/video" element={<Navigate to="/edisi/video" replace />} />
              <Route path="/division/writing" element={<Navigate to="/edisi/tulis" replace />} />
              <Route path="/division/meme" element={<Navigate to="/edisi/meme" replace />} />
              <Route path="/division/coding" element={<Navigate to="/edisi/kode" replace />} />
              <Route path="/studio" element={<MotionPage><Studio /></MotionPage>} />
              <Route path="/settings" element={<MotionPage><Settings /></MotionPage>} />
              <Route path="/profile/:username" element={<MotionPage><Profil /></MotionPage>} />

              {/* Rute Admin */}
              <Route path="/admin" element={
                <AdminGuard roles={['admin', 'moderator']}>
                  <AdminLayout />
                </AdminGuard>
              }>
                <Route index element={<AdminHome />} />
                <Route path="users" element={<AdminGuard><AdminUsers /></AdminGuard>} />
                {/* Antrean konten boleh dipegang moderator; sisanya khusus admin. */}
                <Route path="content" element={<AdminContent />} />
                <Route path="announcements" element={<AdminGuard><AdminAnnouncements /></AdminGuard>} />
                <Route path="settings" element={<AdminGuard><AdminSettings /></AdminGuard>} />
              </Route>
              <Route path="*" element={<MotionPage><NotFound /></MotionPage>} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </div>
    </AnimatePresence>
  );
};

import { useWebHaptics } from 'web-haptics/react';

const GlobalHaptics = () => {
  const { trigger } = useWebHaptics();

  useEffect(() => {
    const handleCaptureClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('button') || target.closest('a')) {
        trigger();
      }
    };

    // Use capture phase to ensure it detects clicks even ifstopPropagation is used
    document.addEventListener('click', handleCaptureClick, true);
    return () => document.removeEventListener('click', handleCaptureClick, true);
  }, [trigger]);

  return null;
};

const AppContent = () => {
  const { pathname } = useLocation();
  const path = pathname.toLowerCase();
  // Studio dan Admin membawa kerangkanya sendiri (bilah atas/sisi), jadi tanpa nav dan footer situs.
  const bare = path === '/studio' || path === '/admin' || path.startsWith('/admin/');
  const isGallery = path === '/karya';

  return (
    <div className="relative flex min-h-screen flex-col bg-[#EDEDEB] font-sans text-[#0E0E0F] selection:bg-[#0E0E0F] selection:text-[#EDEDEB]">
      <GlobalHaptics />
      {!bare && <Cursor />}
      {!bare && !isGallery && <ScrollProgress />}
      {!bare && <ModernNav />}
      <main className={`flex-grow ${!bare && path !== '/' ? 'pt-[var(--nav-h)]' : ''}`}>
        <AnimatedRoutes />
      </main>
      {!bare && !isGallery && <ModernFooter />}
    </div>
  );
};

export default function App() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <ErrorBoundary>
      <AuthProvider>
        <LoadingTimeoutProvider>
          <Router>
            <SystemLogProvider>
              <ScrollToTop />
              <AppContent />
            </SystemLogProvider>
          </Router>
        </LoadingTimeoutProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}