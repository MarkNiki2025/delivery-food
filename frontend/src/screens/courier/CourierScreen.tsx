'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { courierMeQuery } from '@/entities/courier/courier.queries';
import { useCourierLocation } from '@/features/courier-location/useCourierLocation';
import { useCourierLocationStore } from '@/features/courier-location/courier-location.store';
import { useDeliveryActions } from './hooks/useDeliveryActions';
import { useOfferActions } from './hooks/useOfferActions';
import { useShift } from './hooks/useShift';
import { ActiveOrderPanel } from './components/ActiveOrderPanel';
import { CourierHeader } from './components/CourierHeader';
import { MockLocationDialog } from './components/MockLocationDialog';
import { OfferPanel } from './components/OfferPanel';
import { ShiftPanel } from './components/ShiftPanel';
import { WaitingPanel } from './components/WaitingPanel';

export function CourierScreen() {
  const t = useTranslations('courier');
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
        <Button variant="outline" onClick={() => query.refetch()}>
          {t('retry')}
        </Button>
      </main>
    );
  }

  const courier = query.data;
  const activeOrder = courier.activeOrder;
  const offer = courier.offer;

  return (
    <main className="flex flex-col gap-4 px-4 py-6">
      <CourierHeader isOnline={isOnline} mockPosition={mockPosition} onOpenMock={() => setMockDialogOpen(true)} />

      <ShiftPanel
        isOnline={isOnline}
        position={position}
        lastSentAt={lastSentAt}
        locationError={locationError}
        hasActiveOrder={Boolean(activeOrder)}
        goOnlinePending={online.isPending}
        goOfflinePending={offline.isPending}
        onGoOnline={() => online.mutate()}
        onGoOffline={() => offline.mutate()}
        onRetryGeo={() => setLocationRetry((value) => value + 1)}
      />

      {activeOrder ? (
        <ActiveOrderPanel
          order={activeOrder}
          courierPosition={position}
          pickUpPending={pickUp.isPending}
          deliverPending={deliver.isPending}
          onPickUp={() => pickUp.mutate(activeOrder.id)}
          onDeliver={() => deliver.mutate(activeOrder.id)}
        />
      ) : offer ? (
        <OfferPanel
          offer={offer}
          acceptPending={accept.isPending}
          declinePending={decline.isPending}
          onAccept={() => accept.mutate(offer.id)}
          onDecline={() => decline.mutate(offer.id)}
        />
      ) : isOnline ? (
        <WaitingPanel />
      ) : null}

      {process.env.NODE_ENV === 'development' && (
        <MockLocationDialog open={mockDialogOpen} onOpenChange={setMockDialogOpen} />
      )}
    </main>
  );
}
