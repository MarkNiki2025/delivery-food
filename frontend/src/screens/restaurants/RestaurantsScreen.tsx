'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useEffectEvent, useState } from 'react';
import type { RestaurantsParams } from '@/entities/restaurant/restaurant.types';
import { useDeliveryAddressStore } from '@/features/delivery-address/model/delivery-address.store';
import { CatalogToolbar } from './components/CatalogToolbar';
import { CuisineChips } from './components/CuisineChips';
import { RestaurantsGrid } from './components/RestaurantsGrid';
import { useCatalogFilters } from './hooks/useCatalogFilters';
import { useDebouncedValue } from '@/shared/lib/useDebouncedValue';

const SEARCH_DEBOUNCE_MS = 300;

export function RestaurantsScreen() {
  const t = useTranslations('catalog');
  const { filters, setFilters, resetFilters, isFiltered } = useCatalogFilters();
  const { lat, lng } = useDeliveryAddressStore((state) => state.address);
  const [search, setSearch] = useState(filters.q);
  const debouncedSearch = useDebouncedValue(search, SEARCH_DEBOUNCE_MS);

  const applySearch = useEffectEvent((value: string) => {
    const q = value.trim();
    if (q !== filters.q) setFilters({ q });
  });

  useEffect(() => {
    applySearch(debouncedSearch);
  }, [debouncedSearch]);

  const params: RestaurantsParams = {
    lat,
    lng,
    sort: filters.sort,
    ...(filters.q && { q: filters.q }),
    ...(filters.cuisine && { cuisine: filters.cuisine }),
    ...(filters.openNow && { openNow: true }),
    ...(filters.maxEta !== null && { maxEta: filters.maxEta }),
  };

  const reset = () => {
    setSearch('');
    resetFilters();
  };

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <CatalogToolbar search={search} onSearchChange={setSearch} filters={filters} onChange={setFilters} />
      <CuisineChips value={filters.cuisine} onChange={(cuisine) => setFilters({ cuisine })} />
      <RestaurantsGrid params={params} canReset={isFiltered} onReset={reset} />
    </main>
  );
}
