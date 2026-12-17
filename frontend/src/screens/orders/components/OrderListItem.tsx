'use client';

import { ReceiptIcon } from 'lucide-react';
import Image from 'next/image';
import { useFormatter, useTranslations } from 'next-intl';
import { OrderStatusBadge } from '@/components/OrderStatusBadge';
import type { OrderListItem as OrderListItemData } from '@/entities/order/order.types';
import { useApproxMoney, useHryvnias } from '@/features/currency/hooks/useMoney';
import { Link } from '@/i18n/navigation';

export function OrderListItem({ order }: { order: OrderListItemData }) {
  const t = useTranslations('order');
  const format = useFormatter();
  const money = useHryvnias();
  const approx = useApproxMoney(order.displayCurrency, order.fxRate)(order.total);

  return (
    <Link
      href={`/orders/${order.id}`}
      className="flex items-center gap-4 rounded-2xl border bg-card p-4 outline-none transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
        {order.restaurant.imageUrl ? (
          <Image
            src={`${process.env.NEXT_PUBLIC_API_URL}${order.restaurant.imageUrl}`}
            alt=""
            fill
            unoptimized
            sizes="64px"
            className="object-cover"
          />
        ) : (
          <ReceiptIcon aria-hidden className="size-6 text-muted-foreground" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-semibold">{order.restaurant.name}</p>
          <OrderStatusBadge status={order.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          {[
            t('title', { number: order.number }),
            format.dateTime(new Date(order.createdAt), { dateStyle: 'medium', timeStyle: 'short' }),
            t('itemsCount', { count: order.itemsCount }),
          ].join(' · ')}
        </p>
        {order.refundedTotal > 0 && (
          <p className="text-sm text-emerald-700 dark:text-emerald-400">
            {t('refundedShort', { amount: money(order.refundedTotal) })}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end">
        <span className="font-semibold">{money(order.total)}</span>
        {approx && <span className="text-xs text-muted-foreground">{approx}</span>}
      </div>
    </Link>
  );
}
