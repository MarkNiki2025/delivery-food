import { queryOptions } from '@tanstack/react-query';
import { getAdminStats } from './admin-stats.api';
import type { AdminStatsDays } from './admin-stats.types';

export function adminStatsQuery(days: AdminStatsDays) {
  return queryOptions({
    queryKey: ['admin-stats', days] as const,
    queryFn: () => getAdminStats(days),
  });
}
