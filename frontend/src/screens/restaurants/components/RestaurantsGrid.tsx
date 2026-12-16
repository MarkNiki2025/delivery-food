'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { restaurantsInfiniteQuery } from '@/entities/restaurant/restaurant.queries';
import type { RestaurantsParams } from '@/entities/restaurant/restaurant.types';
import { RestaurantCard } from './RestaurantCard';

const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4';
const SKELETON_COUNT = 8;

type RestaurantsGridProps = {
  params: RestaurantsParams;
  canReset: boolean;
  onReset: () => void;
};

export function RestaurantsGrid({ params, canReset, onReset }: RestaurantsGridProps) {
  const t = useTranslations('catalog');
  const query = useInfiniteQuery(restaurantsInfiniteQuery(params));

  if (query.isPending) {
    return (
      <div className={GRID} aria-busy="true">
        {Array.from({ length: SKELETON_COUNT }, (_, index) => (
          <Skeleton key={index} className="h-52 rounded-2xl" />
        ))}
      </div>
    );
  }

  if (query.isError) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-10 text-center">
        <p className="font-medium">{t('loadError')}</p>
        <Button variant="outline" onClick={() => query.refetch()}>
          {t('retry')}
        </Button>
      </div>
    );
  }

  const restaurants = query.data.pages.flatMap((page) => page.items);

  if (restaurants.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-10 text-center">
        <p className="font-medium">{t('empty')}</p>
        <p className="text-sm text-muted-foreground">{t('emptyHint')}</p>
        {canReset && (
          <Button variant="outline" className="mt-2" onClick={onReset}>
            {t('resetFilters')}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-6">
      <ul className={`${GRID} w-full`}>
        {restaurants.map((restaurant) => (
          <li key={restaurant.id} className="flex [&>a]:flex-1">
            <RestaurantCard restaurant={restaurant} />
          </li>
        ))}
      </ul>
      {query.hasNextPage && (
        <Button variant="outline" size="lg" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
          {t('loadMore')}
        </Button>
      )}
    </div>
  );
}
