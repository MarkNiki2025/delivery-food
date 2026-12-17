'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Order } from '@/entities/order/order.types';
import { useHryvnias } from '@/features/currency/hooks/useMoney';
import { cn } from '@/shared/lib/utils';
import { useCabinetOrderActions } from '../hooks/useCabinetOrderActions';
import { AcceptCountdown } from './AcceptCountdown';
import { RejectOrderDialog } from './RejectOrderDialog';

const ACCENT: Partial<Record<Order['status'], string>> = {
  PAID: 'border-l-destructive',
  PREPARING: 'border-l-emerald-600',
  READY: 'border-l-primary',
};

type CabinetOrderCardProps = {
  order: Order;
  fresh: boolean;
  actions: ReturnType<typeof useCabinetOrderActions>;
};

export function CabinetOrderCard({ order, fresh, actions }: CabinetOrderCardProps) {
  const t = useTranslations('cabinet');
  const format = useFormatter();
  const money = useHryvnias();
  const [rejecting, setRejecting] = useState(false);
  const busy =
    (actions.accept.isPending && actions.accept.variables === order.id) ||
    (actions.ready.isPending && actions.ready.variables === order.id) ||
    (actions.reject.isPending && actions.reject.variables?.id === order.id);

  return (
    <article
      aria-label={t('card.title', { number: order.number, amount: money(order.total) })}
      className={cn(
        'flex flex-col gap-2 rounded-2xl border border-l-[6px] bg-card px-5 py-4',
        ACCENT[order.status],
        fresh && 'ring-2 ring-primary',
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-lg font-bold">{t('card.title', { number: order.number, amount: money(order.total) })}</h3>
        <span className="shrink-0 text-sm text-muted-foreground">
          {format.dateTime(new Date(order.createdAt), { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>

      <ul className="flex flex-col gap-0.5 text-sm">
        {order.items.map((item, index) => (
          <li key={index}>
            {item.name} × {item.quantity}
            {item.options.length > 0 && (
              <span className="block text-xs text-muted-foreground">
                {item.options.map((option) => option.name).join(', ')}
              </span>
            )}
          </li>
        ))}
      </ul>

      {order.status === 'PAID' && (
        <>
          <AcceptCountdown deadline={order.acceptDeadline} />
          <div className="flex gap-2">
            <Button
              className="flex-1 bg-emerald-600 text-white hover:bg-emerald-700"
              disabled={busy}
              onClick={() => actions.accept.mutate(order.id)}
            >
              {t('actions.accept')}
            </Button>
            <Button variant="outline" className="flex-1" disabled={busy} onClick={() => setRejecting(true)}>
              {t('actions.reject')}
            </Button>
          </div>
          <RejectOrderDialog
            number={order.number}
            open={rejecting}
            pending={actions.reject.isPending}
            onOpenChange={setRejecting}
            onConfirm={(values) =>
              actions.reject.mutate({ id: order.id, ...values }, { onSuccess: () => setRejecting(false) })
            }
          />
        </>
      )}

      {order.status === 'PREPARING' && (
        <>
          <p className="text-sm text-muted-foreground">{t('card.searchingCourier')}</p>
          <Button size="lg" disabled={busy} onClick={() => actions.ready.mutate(order.id)}>
            {t('actions.ready')}
          </Button>
        </>
      )}

      {order.status === 'READY' && <p className="text-sm text-muted-foreground">{t('card.waitingCourier')}</p>}
    </article>
  );
}
