'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { activeOrdersQuery, orderHistoryQuery } from '@/entities/order/order.queries';
import type { OrderListItem as OrderListItemData, OrderStatus } from '@/entities/order/order.types';
import { Link } from '@/i18n/navigation';
import { OrderListItem } from './components/OrderListItem';
import { OrdersColumn } from './components/OrdersColumn';

const COLUMNS = [
  { key: 'awaitingRestaurant', statuses: ['CREATED', 'PAID'] },
  { key: 'preparing', statuses: ['ACCEPTED', 'PREPARING', 'READY'] },
  { key: 'delivering', statuses: ['PICKED_UP'] },
] as const satisfies { key: string; statuses: OrderStatus[] }[];

const SKELETON_COUNT = 3;

export function OrdersScreen() {
  const t = useTranslations('order');
  const active = useQuery(activeOrdersQuery());
  const history = useInfiniteQuery(orderHistoryQuery());
  const activeOrders = active.data?.items ?? [];
  const delivered = history.data?.pages.flatMap((page) => page.items) ?? [];
  const pending = active.isPending || history.isPending;
  const failed = active.isError || history.isError;
  const empty = !pending && !failed && activeOrders.length === 0 && delivered.length === 0;

  const inColumn = (statuses: readonly OrderStatus[]): OrderListItemData[] =>
    activeOrders.filter((order) => statuses.includes(order.status));

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('myOrders')}</h1>

      {pending && (
        <div aria-busy="true" className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <Skeleton key={index} className="h-48 rounded-2xl" />
          ))}
        </div>
      )}

      {failed && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-10 text-center">
          <p className="font-medium">{t('listLoadError')}</p>
          <Button
            variant="outline"
            onClick={() => {
              void active.refetch();
              void history.refetch();
            }}
          >
            {t('retry')}
          </Button>
        </div>
      )}

      {empty && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-10 text-center">
          <p className="font-medium">{t('empty')}</p>
          <Link href="/restaurants" className={buttonVariants()}>
            {t('emptyAction')}
          </Link>
        </div>
      )}

      {!pending && !failed && !empty && (
        <>
          {activeOrders.length > 0 ? (
            <div className="grid items-start gap-4 md:grid-cols-3">
              {COLUMNS.map((column) => (
                <OrdersColumn
                  key={column.key}
                  id={`orders-${column.key}`}
                  title={t(`columns.${column.key}`)}
                  orders={inColumn(column.statuses)}
                />
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground">{t('noActive')}</p>
          )}

          {delivered.length > 0 && (
            <section aria-labelledby="history-title" className="flex flex-col gap-3">
              <h2 id="history-title" className="text-lg font-semibold">
                {t('history')}
              </h2>
              <ul className="grid gap-3 md:grid-cols-2">
                {delivered.map((order) => (
                  <li key={order.id}>
                    <OrderListItem order={order} />
                  </li>
                ))}
              </ul>
              {history.hasNextPage && (
                <Button
                  variant="outline"
                  size="lg"
                  className="self-center"
                  disabled={history.isFetchingNextPage}
                  onClick={() => history.fetchNextPage()}
                >
                  {t('loadMore')}
                </Button>
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}
