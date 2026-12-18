'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import type { AdminStatsDays } from '@/entities/admin-stats/admin-stats.types';
import { usePathname, useRouter } from '@/i18n/navigation';

const VALID: AdminStatsDays[] = [7, 30, 90];

export function useAdminStatsDays() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const days: AdminStatsDays = useMemo(() => {
    const value = Number(searchParams.get('days'));
    return (VALID as number[]).includes(value) ? (value as AdminStatsDays) : 7;
  }, [searchParams]);

  const setDays = useCallback(
    (next: AdminStatsDays) => {
      const href = next === 7 ? pathname : { pathname, query: { days: String(next) } };
      router.push(href, { scroll: false });
    },
    [router, pathname],
  );

  return { days, setDays, options: VALID };
}
