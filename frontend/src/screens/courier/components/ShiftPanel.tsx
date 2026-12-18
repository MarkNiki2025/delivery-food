'use client';

import { LoaderCircleIcon, MapPinIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Point } from '@/entities/courier/courier.types';

type ShiftPanelProps = {
  isOnline: boolean;
  position: Point | null;
  lastSentAt: number | null;
  locationError: 'DENIED' | 'UNAVAILABLE' | 'SEND_FAILED' | null;
  hasActiveOrder: boolean;
  goOnlinePending: boolean;
  goOfflinePending: boolean;
  onGoOnline: () => void;
  onGoOffline: () => void;
  onRetryGeo: () => void;
};

export function ShiftPanel({
  isOnline,
  position,
  lastSentAt,
  locationError,
  hasActiveOrder,
  goOnlinePending,
  goOfflinePending,
  onGoOnline,
  onGoOffline,
  onRetryGeo,
}: ShiftPanelProps) {
  const t = useTranslations('courier');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!lastSentAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [lastSentAt]);

  if (!isOnline) {
    return (
      <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
        <p className="text-sm text-muted-foreground">{t('shift.noGeo')}</p>
        <Button onClick={onGoOnline} disabled={goOnlinePending}>
          {goOnlinePending && <LoaderCircleIcon className="animate-spin" aria-hidden />}
          {t('shift.goOnline')}
        </Button>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
      {locationError || !position ? (
        <>
          <p className="text-sm text-muted-foreground">
            {locationError ? t(`shift.locationError.${locationError}`) : t('shift.locationPending')}
          </p>
          <Button variant="outline" onClick={onRetryGeo}>
            {t('shift.retryGeo')}
          </Button>
        </>
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <MapPinIcon className="size-4" aria-hidden />
          {lastSentAt
            ? t('shift.locationSentAgo', { seconds: Math.max(0, Math.floor((now - lastSentAt) / 1000)) })
            : t('shift.locationPending')}
        </p>
      )}
      <Button variant="outline" onClick={onGoOffline} disabled={goOfflinePending || hasActiveOrder}>
        {goOfflinePending && <LoaderCircleIcon className="animate-spin" aria-hidden />}
        {hasActiveOrder ? t('shift.hasActiveOrder') : t('shift.goOffline')}
      </Button>
    </section>
  );
}
