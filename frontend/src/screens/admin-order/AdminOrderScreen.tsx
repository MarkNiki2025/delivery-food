'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { OrderStatusBadge } from '@/components/OrderStatusBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { adminOrderQuery } from '@/entities/admin-order/admin-order.queries';
import type { OrderStatus } from '@/entities/order/order.types';
import { useHryvnias } from '@/features/currency/hooks/useMoney';
import { Link } from '@/i18n/navigation';
import { toApiError } from '@/shared/api/api-error';
import { CancelOrderDialog } from './components/CancelOrderDialog';
import { StatusTimeline } from './components/StatusTimeline';
import { useAdminOrderActions } from './hooks/useAdminOrderActions';

const CANCELLABLE: OrderStatus[] = ['PAID', 'ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP'];

export function AdminOrderScreen() {
  const t = useTranslations('admin.orderDetails');
  const money = useHryvnias();
  const format = useFormatter();
  const { id } = useParams<{ id: string }>();
  const query = useQuery(adminOrderQuery(id));
  const { cancel } = useAdminOrderActions(id);
  const [cancelOpen, setCancelOpen] = useState(false);

  if (query.isPending) {
    return (
      <main aria-busy="true" className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-6">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-64 rounded-2xl" />
      </main>
    );
  }

  if (query.isError) {
    const notFound = [400, 404].includes(toApiError(query.error).status);
    return (
      <main className="mx-auto flex max-w-4xl flex-col items-center gap-3 px-4 py-10 text-center">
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
  const dateTime = (value: string) => format.dateTime(new Date(value), { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-6">
      <Link href="/admin/orders" className="text-sm text-muted-foreground hover:underline">
        ← {t('backToList')}
      </Link>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{t('summary.title', { number: order.number })}</h1>
        <OrderStatusBadge status={order.status} />
      </div>

      <section className="grid gap-4 rounded-2xl border bg-card p-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">{t('summary.createdAt')}</span>
          <span>{dateTime(order.createdAt)}</span>
        </div>
        {order.contacts.client && (
          <div className="flex flex-col gap-1">
            <span className="text-sm text-muted-foreground">{t('summary.client')}</span>
            <span>{order.contacts.client.name}</span>
            <span className="text-sm text-muted-foreground">{order.contacts.client.email}</span>
            {order.contacts.client.phone && (
              <span className="text-sm text-muted-foreground">{order.contacts.client.phone}</span>
            )}
          </div>
        )}
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">{t('summary.restaurant')}</span>
          <span>{order.restaurant.name}</span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">{t('summary.courier')}</span>
          {order.contacts.courier ? (
            <>
              <span>{order.contacts.courier.name}</span>
              <span className="text-sm text-muted-foreground">{order.contacts.courier.email}</span>
              {order.contacts.courier.phone && (
                <span className="text-sm text-muted-foreground">{order.contacts.courier.phone}</span>
              )}
            </>
          ) : (
            <span className="text-muted-foreground">{t('summary.noCourier')}</span>
          )}
        </div>
        <div className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-sm text-muted-foreground">{t('summary.address')}</span>
          <span>{[order.addressText, order.addressApartment].filter(Boolean).join(', ')}</span>
        </div>
      </section>

      <section className="flex flex-col gap-2 rounded-2xl border bg-card p-5 text-sm">
        <ul className="flex flex-col gap-2">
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
        <div className="flex flex-col gap-1 border-t pt-3">
          <p className="flex justify-between text-muted-foreground">
            <span>{t('summary.deliveryFee')}</span>
            <span>{money(order.deliveryFee)}</span>
          </p>
          {order.discount > 0 && (
            <p className="flex justify-between text-muted-foreground">
              <span>{t('summary.discount')}</span>
              <span>-{money(order.discount)}</span>
            </p>
          )}
          <p className="flex justify-between font-bold">
            <span>{t('summary.total')}</span>
            <span>{money(order.total)}</span>
          </p>
          {order.refundedTotal > 0 && (
            <p className="flex justify-between text-emerald-700 dark:text-emerald-400">
              <span>{t('summary.refundedTotal')}</span>
              <span>{money(order.refundedTotal)}</span>
            </p>
          )}
        </div>
      </section>

      {CANCELLABLE.includes(order.status) && (
        <Button variant="destructive" className="self-start" onClick={() => setCancelOpen(true)}>
          {t('cancel.action')}
        </Button>
      )}

      <section aria-labelledby="history-title" className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
        <h2 id="history-title" className="text-lg font-bold">
          {t('history.title')}
        </h2>
        <StatusTimeline history={order.history} />
      </section>

      {order.payments.length > 0 && (
        <section aria-labelledby="payments-title" className="flex flex-col gap-2 rounded-2xl border bg-card p-5 text-sm">
          <h2 id="payments-title" className="text-lg font-bold">
            {t('payments.title')}
          </h2>
          <ul className="flex flex-col gap-2">
            {order.payments.map((payment, index) => (
              <li key={index} className="flex justify-between gap-3">
                <span>
                  {payment.type} · {payment.status} · {dateTime(payment.createdAt)}
                </span>
                <span className="shrink-0">{money(payment.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {order.refunds.length > 0 && (
        <section aria-labelledby="refunds-title" className="flex flex-col gap-2 rounded-2xl border bg-card p-5 text-sm">
          <h2 id="refunds-title" className="text-lg font-bold">
            {t('refunds.title')}
          </h2>
          <ul className="flex flex-col gap-2">
            {order.refunds.map((refund, index) => (
              <li key={index} className="flex justify-between gap-3">
                <span>
                  {refund.reason} · {refund.status} · {dateTime(refund.createdAt)}
                </span>
                <span className="shrink-0">{money(refund.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <CancelOrderDialog
        number={order.number}
        open={cancelOpen}
        pending={cancel.isPending}
        onOpenChange={setCancelOpen}
        onConfirm={(values) =>
          cancel.mutate(values, {
            onSuccess: () => setCancelOpen(false),
          })
        }
      />
    </main>
  );
}
