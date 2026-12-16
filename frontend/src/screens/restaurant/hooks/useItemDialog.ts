'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';

export function useItemDialog() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const itemId = searchParams.get('item');

  const open = useCallback(
    (id: string) => router.push({ pathname, query: { item: id } }, { scroll: false }),
    [router, pathname],
  );

  const close = useCallback(() => router.replace(pathname, { scroll: false }), [router, pathname]);

  return { itemId, open, close };
}
