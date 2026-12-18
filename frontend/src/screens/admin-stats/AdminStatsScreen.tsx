'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { buttonVariants, Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { adminStatsQuery } from '@/entities/admin-stats/admin-stats.queries';
import { cn } from '@/shared/lib/utils';
import { HoursChart } from './components/HoursChart';
import { RestaurantsChart } from './components/RestaurantsChart';
import { RevenueChart } from './components/RevenueChart';
import { StatTiles } from './components/StatTiles';
import { useAdminStatsDays } from './hooks/useAdminStatsDays';

export function AdminStatsScreen() {
  const t = useTranslations('admin.stats');
  const { days, setDays, options } = useAdminStatsDays();
  const query = useQuery(adminStatsQuery(days));

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <div role="group" aria-label={t('periodLabel')} className="flex gap-2">
          {options.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={days === option}
              onClick={() => setDays(option)}
              className={cn(buttonVariants({ variant: days === option ? 'default' : 'outline', size: 'sm' }))}
            >
              {t('days', { count: option })}
            </button>
          ))}
        </div>
      </div>

      {query.isPending && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-20 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      )}

      {query.isError && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-10 text-center">
          <p className="font-medium">{t('loadError')}</p>
          <Button variant="outline" onClick={() => query.refetch()}>
            {t('retry')}
          </Button>
        </div>
      )}

      {query.isSuccess && (
        <>
          <StatTiles totals={query.data.totals} />
          <RevenueChart daily={query.data.daily} />
          <div className="grid gap-4 lg:grid-cols-2">
            <RestaurantsChart byRestaurant={query.data.byRestaurant} />
            <HoursChart byHour={query.data.byHour} />
          </div>
        </>
      )}
    </main>
  );
}
