import { useTranslations } from 'next-intl';
import type { OrderListItem as OrderListItemData } from '@/entities/order/order.types';
import { OrderListItem } from './OrderListItem';

type OrdersColumnProps = {
  id: string;
  title: string;
  orders: OrderListItemData[];
};

export function OrdersColumn({ id, title, orders }: OrdersColumnProps) {
  const t = useTranslations('order');

  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-3xl bg-accent p-4">
      <h2 id={id} className="px-1 text-lg font-semibold">
        {title} ({orders.length})
      </h2>
      {orders.length === 0 ? (
        <p className="px-1 pb-2 text-sm text-muted-foreground">{t('columnEmpty')}</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {orders.map((order) => (
            <li key={order.id}>
              <OrderListItem order={order} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
