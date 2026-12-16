'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { CUISINES, type Cuisine } from '@/entities/restaurant/restaurant.types';
import { usePathname, useRouter } from '@/i18n/navigation';
import type { CatalogFilters } from '../restaurants.types';

export const FAST_DELIVERY_MINUTES = 30;

const DEFAULT_FILTERS: CatalogFilters = { q: '', cuisine: null, openNow: false, maxEta: null, sort: 'distance' };

function isCuisine(value: string | null): value is Cuisine {
  return value !== null && (CUISINES as readonly string[]).includes(value);
}

function parseFilters(params: URLSearchParams): CatalogFilters {
  const cuisine = params.get('cuisine');
  const maxEta = Number(params.get('maxEta'));
  return {
    q: params.get('q')?.slice(0, 100) ?? '',
    cuisine: isCuisine(cuisine) ? cuisine : null,
    openNow: params.get('openNow') === 'true',
    maxEta: Number.isInteger(maxEta) && maxEta >= 10 && maxEta <= 120 ? maxEta : null,
    sort: params.get('sort') === 'rating' ? 'rating' : 'distance',
  };
}

function toQuery(filters: CatalogFilters): Record<string, string> {
  const query: Record<string, string> = {};
  if (filters.q) query.q = filters.q;
  if (filters.cuisine) query.cuisine = filters.cuisine;
  if (filters.openNow) query.openNow = 'true';
  if (filters.maxEta !== null) query.maxEta = String(filters.maxEta);
  if (filters.sort !== DEFAULT_FILTERS.sort) query.sort = filters.sort;
  return query;
}

export function useCatalogFilters() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const filters = useMemo(() => parseFilters(new URLSearchParams(searchParams.toString())), [searchParams]);

  const setFilters = useCallback(
    (patch: Partial<CatalogFilters>) => {
      const href = { pathname, query: toQuery({ ...filters, ...patch }) };
      const typing = Object.keys(patch).every((key) => key === 'q');
      if (typing) router.replace(href, { scroll: false });
      else router.push(href, { scroll: false });
    },
    [router, pathname, filters],
  );

  const resetFilters = useCallback(() => {
    router.push(pathname, { scroll: false });
  }, [router, pathname]);

  const isFiltered = Object.keys(toQuery(filters)).length > 0;

  return { filters, setFilters, resetFilters, isFiltered };
}
