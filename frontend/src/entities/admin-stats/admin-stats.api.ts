import { api } from '@/shared/api/api';
import type { AdminStatsDays, AdminStatsView } from './admin-stats.types';

export async function getAdminStats(days: AdminStatsDays): Promise<AdminStatsView> {
  const { data } = await api.get<AdminStatsView>('/admin/stats', { params: { days } });
  return data;
}
