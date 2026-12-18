'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { OrderStatusBadge } from '@/components/OrderStatusBadge';
import { Badge } from '@/components/ui/badge';
import type { AdminOrderRow } from '@/entities/admin-order/admin-order.types';
import { useHryvnias } from '@/features/currency/hooks/useMoney';
import { useRouter } from '@/i18n/navigation';

type AdminOrdersTableProps = {
  orders: AdminOrderRow[];
};

export function AdminOrdersTable({ orders }: AdminOrdersTableProps) {
  const t = useTranslations('admin.ordersTable');
  const format = useFormatter();
  const money = useHryvnias();
  const router = useRouter();

  if (orders.length === 0) {
    return <p className="rounded-2xl border bg-card p-8 text-center text-muted-foreground">{t('empty')}</p>;
  }

  return (
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <table className="w-full text-left text-sm">
        <thead className="border-b text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">{t('columns.number')}</th>
            <th className="px-4 py-3 font-medium">{t('columns.status')}</th>
            <th className="px-4 py-3 font-medium">{t('columns.restaurant')}</th>
            <th className="px-4 py-3 font-medium">{t('columns.client')}</th>
            <th className="px-4 py-3 font-medium">{t('columns.courier')}</th>
            <th className="px-4 py-3 font-medium">{t('columns.elapsed')}</th>
            <th className="px-4 py-3 font-medium" />
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr
              key={order.id}
              tabIndex={0}
              role="link"
              onClick={() => router.push(`/admin/orders/${order.id}`)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                router.push(`/admin/orders/${order.id}`);
              }}
              className="cursor-pointer border-b last:border-0 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
            >
              <td className="px-4 py-3 font-medium text-primary">№{order.number}</td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-1">
                  <OrderStatusBadge status={order.status} />
                  {order.flags.map((flag) => (
                    <Badge key={flag} variant="destructive">
                      {t(`flags.${flag}`)}
                    </Badge>
                  ))}
                </div>
              </td>
              <td className="px-4 py-3">{order.restaurant.name}</td>
              <td className="px-4 py-3">
                <span className="block">{order.client.name}</span>
                <span className="block text-xs text-muted-foreground">{order.client.email}</span>
              </td>
              <td className="px-4 py-3">{order.courier?.name ?? t('noCourier')}</td>
              <td className="px-4 py-3 text-muted-foreground">
                {format.relativeTime(new Date(order.createdAt))}
              </td>
              <td className="px-4 py-3 text-right">{money(order.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
