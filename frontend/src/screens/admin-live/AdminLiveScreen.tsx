'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { adminLiveQuery } from '@/entities/admin-order/admin-order.queries';
import { AdminOrdersTable } from '@/components/AdminOrdersTable';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusCounters } from './components/StatusCounters';
import { useAdminLiveFeed } from './hooks/useAdminLiveFeed';

export function AdminLiveScreen() {
  const t = useTranslations('admin.live');
  const query = useQuery(adminLiveQuery());
  useAdminLiveFeed();

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('title')}</h1>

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
          <StatusCounters counts={query.data.counts} />
          <AdminOrdersTable orders={query.data.orders} />
        </>
      )}
    </main>
  );
}
