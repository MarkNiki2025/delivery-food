'use client';

import { useQuery } from '@tanstack/react-query';
import { BikeIcon, LoaderCircleIcon, Undo2Icon } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useCallback, useState } from 'react';
import dynamic from 'next/dynamic';
import { OrderStatusBadge } from '@/components/OrderStatusBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { orderQuery } from '@/entities/order/order.queries';
import type { OrderStatus } from '@/entities/order/order.types';
import { toApiError } from '@/shared/api/api-error';
import { useApproxMoney, useHryvnias } from '@/features/currency/hooks/useMoney';
import { useOrderRoom } from '@/features/realtime/useOrderRoom';
import { CancelOrderButton } from './components/CancelOrderButton';
import { ComplaintButton } from './components/ComplaintButton';
import { PaymentPanel } from './components/PaymentPanel';

const PAYMENT_POLL_MS = 2000;
const CANCELLABLE: OrderStatus[] = ['CREATED', 'PAID'];
const OrderMap = dynamic(() => import('@/components/Map/OrderMap').then((module) => module.OrderMap), {
  ssr: false,
  loading: () => <Skeleton className="h-64 rounded-2xl" />,
});

export function OrderScreen() {
  const t = useTranslations('order');
  const money = useHryvnias();
  const { id } = useParams<{ id: string }>();
  const [awaitingPayment, setAwaitingPayment] = useState(false);
  const query = useQuery({
    ...orderQuery(id),
    refetchInterval: (current) =>
      awaitingPayment && current.state.data?.status === 'CREATED' ? PAYMENT_POLL_MS : false,
  });
  useOrderRoom(id);
  const markPaid = useCallback(() => setAwaitingPayment(true), []);
  const approx = useApproxMoney(query.data?.displayCurrency ?? 'UAH', query.data?.fxRate);

  if (query.isPending) {
    return (
      <main aria-busy="true" className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-64 rounded-2xl" />
      </main>
    );
  }

  if (query.isError) {
    const notFound = [400, 403, 404].includes(toApiError(query.error).status);
    return (
      <main className="mx-auto flex max-w-3xl flex-col items-center gap-3 px-4 py-10 text-center">
        <p className="font-medium">{notFound ? t('notFound') : t('loadError')}</p>
        {!notFound && (
          <Button variant="outline" onClick={() => query.refetch()}>
            {t('retry')}
          </Button>
        )}
      </main>
    );
  }

  const order = query.data;
  const payable = order.status === 'CREATED';
  const refunded = order.refundedTotal;

  return (
    <main className={`mx-auto flex flex-col gap-4 px-4 py-6 ${payable ? 'max-w-5xl' : 'max-w-3xl'}`}>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{t('title', { number: order.number })}</h1>
        <OrderStatusBadge status={order.status} />
      </div>
      {refunded > 0 && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl bg-emerald-600/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-400"
        >
          <Undo2Icon className="size-4 shrink-0" aria-hidden />
          {t('cancel.refunded', { amount: money(refunded) })}
        </p>
      )}
      <div className={payable ? 'grid items-start gap-4 lg:grid-cols-[1fr_22rem]' : 'flex flex-col'}>
        <div className="flex flex-col gap-4">
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <OrderMap
              order={order}
              courier={
                order.courier?.lat !== null && order.courier?.lng !== null && order.courier
                  ? { lat: order.courier.lat, lng: order.courier.lng }
                  : null
              }
            />
          </Suspense>
          {order.courier && (
            <p className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm">
              <BikeIcon className="size-4 shrink-0 text-primary" aria-hidden />
              <span>
                {t('courier.title')}: <strong>{order.courier.name}</strong>
                {order.courier.etaMinutes !== null && (
                  <span className="text-muted-foreground"> · {t('courier.eta', { min: order.courier.etaMinutes })}</span>
                )}
              </span>
            </p>
          )}
          <section aria-labelledby="order-items" className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
            <h2 id="order-items" className="text-lg font-bold">
              {t('items')}
            </h2>
            <ul className="flex flex-col gap-2 text-sm">
              {order.items.map((item, index) => (
                <li key={`${item.name}-${index}`} className="flex justify-between gap-3">
                  <span>
                    {item.name} × {item.quantity}
                    {item.options.length > 0 && (
                      <span className="block text-xs text-muted-foreground">
                        {item.options.map((option) => option.name).join(', ')}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0">{money(item.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <p className="flex justify-between border-t pt-3 font-bold">
              <span>{t('total')}</span>
              <span>
                {money(order.total)}
                {approx(order.total) && (
                  <span className="font-normal text-muted-foreground"> ({approx(order.total)})</span>
                )}
              </span>
            </p>
            {approx(order.total) && <p className="text-sm text-muted-foreground">{t('payInHryvnias')}</p>}
            <p className="text-sm text-muted-foreground">
              {[order.addressText, order.addressApartment && t('apartment', { value: order.addressApartment })]
                .filter(Boolean)
                .join(', ')}
            </p>
          </section>
          {CANCELLABLE.includes(order.status) && <CancelOrderButton order={order} />}
          {order.status === 'DELIVERED' && <ComplaintButton orderId={order.id} />}
        </div>
        {payable &&
          (awaitingPayment ? (
            <section
              aria-labelledby="payment-title"
              aria-live="polite"
              className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-6 text-center"
            >
              <LoaderCircleIcon className="size-6 animate-spin text-primary" aria-hidden />
              <h2 id="payment-title" className="font-bold">
                {t('payment.awaitingTitle')}
              </h2>
              <p className="text-sm text-muted-foreground">{t('payment.awaiting')}</p>
            </section>
          ) : (
            <PaymentPanel orderId={order.id} amount={order.total} onPaid={markPaid} />
          ))}
      </div>
    </main>
  );
}
