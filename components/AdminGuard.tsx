// Pelindung rute khusus admin. Kalo bukan admin, tendang ke home.
import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { LoadingMark } from './modern/ui';

interface AdminGuardProps {
    children: React.ReactNode;
    /** Peran yang boleh masuk. Bawaan: hanya admin. Moderator hanya boleh ke antrean konten. */
    roles?: string[];
}

export const AdminGuard: React.FC<AdminGuardProps> = ({ children, roles = ['admin'] }) => {
    const { profile, loading, profileLoading } = useAuth();

    // Tunggu profil selesai dimuat: tanpa ini admin sah dialihkan ke beranda saat refresh di /admin.
    if (loading || profileLoading) {
        return (
            <div className="bg-[#EDEDEB] text-[#0E0E0F]">
                <LoadingMark label="Memeriksa akses" />
            </div>
        );
    }

    if (!profile || !roles.includes(profile.role)) {
        return <Navigate to="/" replace />;
    }

    return <>{children}</>;
};
