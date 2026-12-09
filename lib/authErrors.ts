// Terjemahan pesan galat auth Supabase ke bahasa Indonesia yang bisa ditindaklanjuti. Murni, bisa diuji.

export const USERNAME_RE = /^[a-z0-9_.]{3,24}$/;

/** Kembalikan pesan galat untuk username, atau null bila valid. Huruf kecil, angka, titik, garis bawah. */
export const validateUsername = (raw: string): string | null => {
  const u = raw.trim();
  if (u.length < 3) return 'Username minimal 3 karakter.';
  if (u.length > 24) return 'Username maksimal 24 karakter.';
  if (!USERNAME_RE.test(u)) return 'Username hanya boleh huruf kecil, angka, titik, dan garis bawah.';
  return null;
};

export const authErrorMessage = (err: { message?: string; code?: string } | null | undefined, mode: 'login' | 'register'): string => {
  const msg = (err?.message ?? '').toLowerCase();
  const code = err?.code ?? '';
  if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) return 'Email atau password salah.';
  if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) return 'Email belum diverifikasi. Cek kotak masukmu lalu coba lagi.';
  if (code === 'user_already_exists' || msg.includes('already registered')) return 'Email ini sudah terdaftar. Coba masuk, atau gunakan email lain.';
  if (code === 'weak_password' || msg.includes('password should be')) return 'Password terlalu lemah. Gunakan minimal 6 karakter.';
  if (msg.includes('database error saving new user')) return 'Username itu sudah dipakai. Coba username lain.';
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || msg.includes('rate limit')) return 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.';
  if (msg.includes('failed to fetch') || msg.includes('network')) return 'Tidak ada koneksi ke server. Periksa internetmu.';
  return mode === 'login' ? 'Gagal masuk. Periksa email dan password.' : 'Gagal mendaftar. Silakan coba lagi.';
};
