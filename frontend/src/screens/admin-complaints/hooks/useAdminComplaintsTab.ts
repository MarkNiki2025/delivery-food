'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';

export type ComplaintsTab = 'OPEN' | 'DONE';

export function useAdminComplaintsTab() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const tab: ComplaintsTab = useMemo(
    () => (searchParams.get('tab') === 'done' ? 'DONE' : 'OPEN'),
    [searchParams],
  );

  const setTab = useCallback(
    (next: ComplaintsTab) => {
      const href = next === 'OPEN' ? pathname : { pathname, query: { tab: 'done' } };
      router.push(href, { scroll: false });
    },
    [router, pathname],
  );

  return { tab, setTab };
}
