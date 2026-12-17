'use client';

import { useQuery } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { useFormatter, useTranslations } from 'next-intl';
import { BikeIcon, LoaderCircleIcon, MapPinIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { courierMeQuery } from '@/entities/courier/courier.queries';
import { useCourierLocation } from '@/features/courier-location/useCourierLocation';
import { useCourierLocationStore } from '@/features/courier-location/courier-location.store';
import { useHryvnias } from '@/features/currency/hooks/useMoney';
import { useDeliveryActions } from './hooks/useDeliveryActions';
import { useOfferActions } from './hooks/useOfferActions';
import { MockLocationDialog } from './components/MockLocationDialog';
import { useShift } from './hooks/useShift';

const OrderMap = dynamic(() => import('@/components/Map/OrderMap').then((module) => module.OrderMap), {
  ssr: false,
  loading: () => <Skeleton className="h-64 rounded-2xl" />,
});

export function CourierScreen() {
  const t = useTranslations('courier');
  const format = useFormatter();
  const hryvnias = useHryvnias();
  const [locationRetry, setLocationRetry] = useState(0);
  const [mockDialogOpen, setMockDialogOpen] = useState(false);
  const query = useQuery(courierMeQuery());
  const { online, offline } = useShift();
  const { accept, decline } = useOfferActions();
  const { pickUp, deliver } = useDeliveryActions();
  const position = useCourierLocationStore((state) => state.position);
  const lastSentAt = useCourierLocationStore((state) => state.lastSentAt);
  const locationError = useCourierLocationStore((state) => state.error);
  const mockPosition = useCourierLocationStore((state) => state.mockPosition);
  const isOnline = query.data?.isOnline ?? false;
  useCourierLocation(isOnline, locationRetry);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut =
        (event.altKey && event.shiftKey && event.code === 'KeyL') ||
        (event.ctrlKey && event.altKey && event.code === 'KeyM');
      if (shortcut) {
        event.preventDefault();
        setMockDialogOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const distance = (meters: number) =>
    format.number(meters, { style: 'unit', unit: 'meter', unitDisplay: 'short' });

  if (query.isPending) {
    return (
      <main className="flex flex-col gap-4 px-4 py-6">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-44 rounded-2xl" />
      </main>
    );
  }

  if (query.isError) {
    return (
      <main className="flex flex-col items-center gap-3 px-4 py-10 text-center">
        <p>{t('loadError')}</p>
        <Button variant="outline" onClick={() => query.refetch()}>{t('retry')}</Button>
      </main>
    );
  }

  const courier = query.data;
  const activeOrder = courier.activeOrder;
  const offer = courier.offer;

  return (
    <main className="flex flex-col gap-4 px-4 py-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <div className="flex items-center gap-2">
          {process.env.NODE_ENV === 'development' && (
            <Button variant="outline" size="sm" onClick={() => setMockDialogOpen(true)}>
              {t('mock.open')}
            </Button>
          )}
          <span className="rounded-full border px-3 py-1 text-sm">
            {isOnline ? t('shift.online') : t('shift.offline')}
          </span>
        </div>
      </header>

      {process.env.NODE_ENV === 'development' && mockPosition && (
        <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
          {t('mock.active', { lat: mockPosition.lat, lng: mockPosition.lng })} — Alt+Shift+L / Ctrl+Alt+M
        </p>
      )}

      {!isOnline ? (
        <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">{t('shift.noGeo')}</p>
          <Button onClick={() => online.mutate()} disabled={online.isPending}>
            {online.isPending && <LoaderCircleIcon className="animate-spin" aria-hidden />}
            {t('shift.goOnline')}
          </Button>
        </section>
      ) : (
        <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
          {locationError || !position ? (
            <>
              <p className="text-sm text-muted-foreground">
                {locationError ? t(`shift.locationError.${locationError}`) : t('shift.locationPending')}
              </p>
              <Button variant="outline" onClick={() => setLocationRetry((value) => value + 1)}>
                {t('shift.retryGeo')}
              </Button>
            </>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <MapPinIcon className="size-4" aria-hidden />
              {lastSentAt
                ? t('shift.locationSentAgo', { seconds: Math.max(0, Math.floor((Date.now() - lastSentAt) / 1000)) })
                : t('shift.locationPending')}
            </p>
          )}
          <Button
            variant="outline"
            onClick={() => offline.mutate()}
            disabled={offline.isPending || Boolean(activeOrder)}
          >
            {offline.isPending && <LoaderCircleIcon className="animate-spin" aria-hidden />}
            {activeOrder ? t('shift.hasActiveOrder') : t('shift.goOffline')}
          </Button>
        </section>
      )}

      {activeOrder ? (
        <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
          <h2 className="text-lg font-bold">{t('active.title', { number: activeOrder.number })}</h2>
          <OrderMap order={activeOrder} courier={position} />
          <div className="flex flex-col gap-2 text-sm">
            <p><strong>{t('active.restaurant')}:</strong> {activeOrder.restaurant.name}</p>
            <p><strong>{t('active.customer')}:</strong> {activeOrder.addressText}</p>
          </div>
          {activeOrder.status === 'PREPARING' && (
            <p className="text-sm text-muted-foreground">{t('active.pickUpDisabled')}</p>
          )}
          {activeOrder.status === 'READY' && (
            <Button onClick={() => pickUp.mutate(activeOrder.id)} disabled={pickUp.isPending}>
              {pickUp.isPending && <LoaderCircleIcon className="animate-spin" aria-hidden />}
              {t('active.pickUp')}
            </Button>
          )}
          {activeOrder.status === 'PICKED_UP' && (
            <Button onClick={() => deliver.mutate(activeOrder.id)} disabled={deliver.isPending}>
              {deliver.isPending && <LoaderCircleIcon className="animate-spin" aria-hidden />}
              {t('active.deliver')}
            </Button>
          )}
        </section>
      ) : offer ? (
        <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <BikeIcon className="size-5" aria-hidden />
            {t('offer.title', { number: offer.order.number })}
          </h2>
          <div className="flex flex-col gap-2 text-sm">
            <p>{t('offer.toRestaurant', { distance: offer.order.pickupDistanceM === null ? '—' : distance(offer.order.pickupDistanceM) })}</p>
            <p>{t('offer.toCustomer', { distance: distance(offer.order.distanceM) })}</p>
            <p className="font-semibold">{t('offer.earning', { amount: hryvnias(offer.order.courierEarning ?? 0) })}</p>
            <p>{offer.order.restaurant.name}, {offer.order.restaurant.addressText}</p>
            <p>{offer.order.addressText}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => decline.mutate(offer.id)} disabled={decline.isPending || accept.isPending}>
              {t('offer.decline')}
            </Button>
            <Button onClick={() => accept.mutate(offer.id)} disabled={accept.isPending || decline.isPending}>
              {accept.isPending && <LoaderCircleIcon className="animate-spin" aria-hidden />}
              {accept.isPending ? t('offer.accepting') : t('offer.accept')}
            </Button>
          </div>
        </section>
      ) : isOnline ? (
        <section className="flex flex-col gap-2 rounded-2xl border bg-card p-5">
          <h2 className="font-bold">{t('waiting.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('waiting.hint')}</p>
        </section>
      ) : null}
      {process.env.NODE_ENV === 'development' && (
        <MockLocationDialog open={mockDialogOpen} onOpenChange={setMockDialogOpen} />
      )}
    </main>
  );
}
