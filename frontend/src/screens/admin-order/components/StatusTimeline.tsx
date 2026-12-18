import { useFormatter, useTranslations } from 'next-intl';
import { OrderStatusBadge } from '@/components/OrderStatusBadge';
import type { AdminOrderDetails } from '@/entities/admin-order/admin-order.types';

type StatusTimelineProps = {
  history: AdminOrderDetails['history'];
};

const ACTOR_KEY = {
  ADMIN: 'actorAdmin',
  CLIENT: 'actorClient',
  RESTAURANT: 'actorRestaurant',
  COURIER: 'actorCourier',
} as const;

export function StatusTimeline({ history }: StatusTimelineProps) {
  const t = useTranslations('admin.orderDetails.history');
  const format = useFormatter();

  return (
    <ol className="flex flex-col gap-3">
      {history.map((entry) => (
        <li key={entry.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="w-36 shrink-0 text-muted-foreground">
            {format.dateTime(new Date(entry.createdAt), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </span>
          <OrderStatusBadge status={entry.to} />
          <span className="text-muted-foreground">{t(entry.actorRole ? ACTOR_KEY[entry.actorRole] : 'actorSystem')}</span>
          {entry.reason && <span>— {entry.reason}</span>}
          {entry.comment && <span className="text-muted-foreground">({entry.comment})</span>}
        </li>
      ))}
    </ol>
  );
}
