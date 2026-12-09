import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';

// Jumlah karya menunggu dan laporan terbuka. Dipakai bersama oleh kerangka Admin (titik hitung di menu) dan antrean Konten.
export const useQueueCounts = () =>
  useQuery({
    queryKey: ['admin-queue-counts'],
    queryFn: async () => {
      const [p, r] = await Promise.all([
        supabase.from('works').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('work_reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      ]);
      return { pending: p.count ?? 0, reports: r.count ?? 0 };
    },
    refetchInterval: 60_000,
  });
