'use client';

import { useFormatter, useTranslations } from 'next-intl';
import type { OrderListItem as OrderListItemData, OrderStatus } from '@/entities/order/order.types';
import { useApproxMoney, useHryvnias } from '@/features/currency/hooks/useMoney';
import { Link } from '@/i18n/navigation';
import { cn } from '@/shared/lib/utils';
import { useSecondsLeft } from '@/shared/lib/useSecondsLeft';

const ACCENT: Record<OrderStatus, string> = {
  CREATED: 'border-l-amber-500 [--status:var(--color-amber-700)] dark:[--status:var(--color-amber-300)]',
  PAID: 'border-l-sky-500 [--status:var(--color-sky-700)] dark:[--status:var(--color-sky-300)]',
  ACCEPTED: 'border-l-sky-500 [--status:var(--color-sky-700)] dark:[--status:var(--color-sky-300)]',
  PREPARING: 'border-l-primary [--status:var(--primary)]',
  READY: 'border-l-primary [--status:var(--primary)]',
  PICKED_UP: 'border-l-primary [--status:var(--primary)]',
  DELIVERED: 'border-l-emerald-600 [--status:var(--color-emerald-700)] dark:[--status:var(--color-emerald-300)]',
  CANCELLED: 'border-l-destructive [--status:var(--destructive)]',
  REJECTED: 'border-l-destructive [--status:var(--destructive)]',
};

export function OrderListItem({ order }: { order: OrderListItemData }) {
  const t = useTranslations('order');
  const format = useFormatter();
  const money = useHryvnias();
  const approx = useApproxMoney(order.displayCurrency, order.fxRate)(order.total);
  const secondsLeft = useSecondsLeft(order.status === 'PAID' ? order.acceptDeadline : null);

  return (
    <Link
      href={`/orders/${order.id}`}
      className={cn(
        'flex min-h-36 flex-col gap-2 rounded-2xl border border-l-[6px] bg-card px-6 py-5 outline-none transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50',
        ACCENT[order.status],
      )}
    >
      <p className="text-xl font-bold">
        {t('listTitle', { number: order.number, amount: money(order.total) })}
        {approx && <span className="text-base font-normal text-muted-foreground"> ({approx})</span>}
      </p>
      <p className="text-base text-muted-foreground">
        {order.restaurant.name} · {t('itemsCount', { count: order.itemsCount })}
      </p>
      <p className="text-base">
        <span className="font-medium text-(--status)">{t(`status.${order.status}`)}</span>
        <span className="text-muted-foreground">
          {' · '}
          {format.dateTime(new Date(order.createdAt), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
        </span>
        {order.refundedTotal > 0 && (
          <span className="text-emerald-700 dark:text-emerald-400">
            {' · '}
            {t('refundedShort', { amount: money(order.refundedTotal) })}
          </span>
        )}
      </p>
      {secondsLeft > 0 && (
        <p className="text-base font-medium text-destructive">
          {t('acceptWithin', {
            time: `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`,
          })}
        </p>
      )}
    </Link>
  );
}
