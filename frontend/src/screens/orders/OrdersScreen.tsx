'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ordersInfiniteQuery } from '@/entities/order/order.queries';
import { Link } from '@/i18n/navigation';
import { OrderListItem } from './components/OrderListItem';

const SKELETON_COUNT = 4;

export function OrdersScreen() {
  const t = useTranslations('order');
  const query = useInfiniteQuery(ordersInfiniteQuery());
  const orders = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('myOrders')}</h1>

      {query.isPending && (
        <div aria-busy="true" className="flex flex-col gap-3">
          {Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <Skeleton key={index} className="h-24 rounded-2xl" />
          ))}
        </div>
      )}

      {query.isError && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-10 text-center">
          <p className="font-medium">{t('listLoadError')}</p>
          <Button variant="outline" onClick={() => query.refetch()}>
            {t('retry')}
          </Button>
        </div>
      )}

      {query.isSuccess && orders.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-10 text-center">
          <p className="font-medium">{t('empty')}</p>
          <Link href="/restaurants" className={buttonVariants()}>
            {t('emptyAction')}
          </Link>
        </div>
      )}

      {orders.length > 0 && (
        <ul className="flex flex-col gap-3">
          {orders.map((order) => (
            <li key={order.id}>
              <OrderListItem order={order} />
            </li>
          ))}
        </ul>
      )}

      {query.hasNextPage && (
        <Button
          variant="outline"
          size="lg"
          className="self-center"
          disabled={query.isFetchingNextPage}
          onClick={() => query.fetchNextPage()}
        >
          {t('loadMore')}
        </Button>
      )}
    </main>
  );
}
