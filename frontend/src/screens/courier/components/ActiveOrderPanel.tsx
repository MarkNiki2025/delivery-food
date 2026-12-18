'use client';

import dynamic from 'next/dynamic';
import { LoaderCircleIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { Order } from '@/entities/order/order.types';
import type { Point } from '@/entities/courier/courier.types';

const OrderMap = dynamic(() => import('@/components/Map/OrderMap').then((module) => module.OrderMap), {
  ssr: false,
  loading: () => <Skeleton className="h-64 rounded-2xl" />,
});

type ActiveOrderPanelProps = {
  order: Order;
  courierPosition: Point | null;
  pickUpPending: boolean;
  deliverPending: boolean;
  onPickUp: () => void;
  onDeliver: () => void;
};

export function ActiveOrderPanel({
  order,
  courierPosition,
  pickUpPending,
  deliverPending,
  onPickUp,
  onDeliver,
}: ActiveOrderPanelProps) {
  const t = useTranslations('courier.active');

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <h2 className="text-lg font-bold">{t('title', { number: order.number })}</h2>
      <OrderMap order={order} courier={courierPosition} />
      <div className="flex flex-col gap-2 text-sm">
        <p>
          <strong>{t('restaurant')}:</strong> {order.restaurant.name}
        </p>
        <p>
          <strong>{t('customer')}:</strong> {order.addressText}
        </p>
      </div>
      {order.status === 'PREPARING' && <p className="text-sm text-muted-foreground">{t('pickUpDisabled')}</p>}
      {order.status === 'READY' && (
        <Button onClick={onPickUp} disabled={pickUpPending}>
          {pickUpPending && <LoaderCircleIcon className="animate-spin" aria-hidden />}
          {t('pickUp')}
        </Button>
      )}
      {order.status === 'PICKED_UP' && (
        <Button onClick={onDeliver} disabled={deliverPending}>
          {deliverPending && <LoaderCircleIcon className="animate-spin" aria-hidden />}
          {t('deliver')}
        </Button>
      )}
    </section>
  );
}
