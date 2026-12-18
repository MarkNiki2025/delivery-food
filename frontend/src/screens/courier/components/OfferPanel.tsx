'use client';

import { BikeIcon, LoaderCircleIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { Offer } from '@/entities/courier/courier.types';
import { useHryvnias } from '@/features/currency/hooks/useMoney';

type OfferPanelProps = {
  offer: Offer;
  acceptPending: boolean;
  declinePending: boolean;
  onAccept: () => void;
  onDecline: () => void;
};

export function OfferPanel({ offer, acceptPending, declinePending, onAccept, onDecline }: OfferPanelProps) {
  const t = useTranslations('courier.offer');
  const format = useFormatter();
  const hryvnias = useHryvnias();

  const distance = (meters: number) => format.number(meters, { style: 'unit', unit: 'meter', unitDisplay: 'short' });

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <BikeIcon className="size-5" aria-hidden />
        {t('title', { number: offer.order.number })}
      </h2>
      <div className="flex flex-col gap-2 text-sm">
        <p>
          {t('toRestaurant', {
            distance: offer.order.pickupDistanceM === null ? '—' : distance(offer.order.pickupDistanceM),
          })}
        </p>
        <p>{t('toCustomer', { distance: distance(offer.order.distanceM) })}</p>
        <p className="font-semibold">{t('earning', { amount: hryvnias(offer.order.courierEarning ?? 0) })}</p>
        <p>
          {offer.order.restaurant.name}, {offer.order.restaurant.addressText}
        </p>
        <p>{offer.order.addressText}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onDecline} disabled={declinePending || acceptPending}>
          {t('decline')}
        </Button>
        <Button onClick={onAccept} disabled={acceptPending || declinePending}>
          {acceptPending && <LoaderCircleIcon className="animate-spin" aria-hidden />}
          {acceptPending ? t('accepting') : t('accept')}
        </Button>
      </div>
    </section>
  );
}
