'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  activeCabinetOrdersQuery,
  BOARD_STATUSES,
  type BoardStatus,
} from '@/entities/cabinet-order/cabinet-order.queries';
import { cn } from '@/shared/lib/utils';
import { CabinetOrderCard } from './components/CabinetOrderCard';
import { OrderColumn } from './components/OrderColumn';
import { useCabinetOrderActions } from './hooks/useCabinetOrderActions';

export function RestaurantOrdersScreen() {
  const t = useTranslations('cabinet');
  const query = useQuery(activeCabinetOrdersQuery());
  const actions = useCabinetOrderActions();
  const [tab, setTab] = useState<BoardStatus>('PAID');
  const [knownIds, setKnownIds] = useState<Set<string> | null>(null);
  const toasted = useRef(new Set<string>());

  const orders = query.data?.items ?? [];
  const newOrders = orders.filter((order) => order.status === 'PAID');

  if (query.data && knownIds === null) setKnownIds(new Set(newOrders.map((order) => order.id)));

  const fresh = useMemo(
    () => (knownIds ? (query.data?.items ?? []).filter((order) => order.status === 'PAID' && !knownIds.has(order.id)) : []),
    [knownIds, query.data],
  );

  useEffect(() => {
    for (const order of fresh) {
      if (toasted.current.has(order.id)) continue;
      toasted.current.add(order.id);
      toast(t('toast.newOrder', { number: order.number }));
    }
  }, [fresh, t]);

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('title')}</h1>

      {query.isPending && (
        <div aria-busy="true" className="grid gap-4 md:grid-cols-3">
          {BOARD_STATUSES.map((status) => (
            <Skeleton key={status} className="h-64 rounded-3xl" />
          ))}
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
          <div role="tablist" className="flex gap-1 rounded-full border bg-card p-1 md:hidden">
            {BOARD_STATUSES.map((status) => (
              <button
                key={status}
                type="button"
                role="tab"
                aria-selected={tab === status}
                onClick={() => setTab(status)}
                className={cn(
                  'flex-1 rounded-full px-3 py-1.5 text-sm font-medium transition-colors',
                  tab === status ? 'bg-primary text-primary-foreground' : 'text-muted-foreground',
                )}
              >
                {t(`columns.${status}`)} ({orders.filter((order) => order.status === status).length})
              </button>
            ))}
          </div>

          <div className="grid items-start gap-4 md:grid-cols-3">
            {BOARD_STATUSES.map((status) => {
              const column = orders.filter((order) => order.status === status);
              return (
                <OrderColumn
                  key={status}
                  id={`cabinet-${status}`}
                  title={t(`columns.${status}`)}
                  count={column.length}
                  emptyText={t(`empty.${status}`)}
                  hiddenOnMobile={tab !== status}
                >
                  <ul className="flex flex-col gap-4">
                    {column.map((order) => (
                      <li key={order.id}>
                        <CabinetOrderCard
                          order={order}
                          fresh={fresh.some((item) => item.id === order.id)}
                          actions={actions}
                        />
                      </li>
                    ))}
                  </ul>
                </OrderColumn>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}
