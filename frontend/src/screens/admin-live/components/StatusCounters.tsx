import { useTranslations } from 'next-intl';
import type { OrderStatus } from '@/entities/order/order.types';

const ACTIVE_STATUSES: OrderStatus[] = ['PAID', 'ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP'];

type StatusCountersProps = {
  counts: Record<OrderStatus, number>;
};

export function StatusCounters({ counts }: StatusCountersProps) {
  const t = useTranslations('order.status');

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {ACTIVE_STATUSES.map((status) => (
        <div key={status} className="flex flex-col gap-1 rounded-2xl border bg-card p-4">
          <span className="text-sm text-muted-foreground">{t(status)}</span>
          <span className="text-2xl font-bold">{counts[status] ?? 0}</span>
        </div>
      ))}
    </div>
  );
}
