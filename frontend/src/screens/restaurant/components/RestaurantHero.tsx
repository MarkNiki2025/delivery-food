'use client';

import { MapPinIcon, StarIcon } from 'lucide-react';
import Image from 'next/image';
import { useFormatter, useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import type { RestaurantDetails } from '@/entities/restaurant/restaurant.types';
import { useMoney } from '@/features/currency/hooks/useMoney';

const METERS_IN_KM = 1000;

export function RestaurantHero({ restaurant }: { restaurant: RestaurantDetails }) {
  const t = useTranslations('restaurant');
  const tCatalog = useTranslations('catalog');
  const format = useFormatter();
  const money = useMoney();
  const rating = format.number(restaurant.ratingAvg, { maximumFractionDigits: 1 });
  const outOfZone = restaurant.distanceM !== null && restaurant.deliveryFee === null;

  const facts = [
    tCatalog(`cuisines.${restaurant.cuisine}`),
    restaurant.eta && t('eta', { min: restaurant.eta.min, max: restaurant.eta.max }),
    restaurant.isOpen && restaurant.closesAt && t('openUntil', { time: restaurant.closesAt }),
  ].filter(Boolean);

  const delivery = [
    restaurant.deliveryFee === 0 && t('freeDelivery'),
    restaurant.deliveryFee !== null && restaurant.deliveryFee > 0 && t('deliveryFee', { fee: money(restaurant.deliveryFee) }),
    outOfZone && t('outOfDeliveryZone'),
    restaurant.distanceM !== null &&
      format.number(restaurant.distanceM / METERS_IN_KM, { style: 'unit', unit: 'kilometer', maximumFractionDigits: 1 }),
  ].filter(Boolean);

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border bg-card">
      {restaurant.imageUrl && (
        <div className="relative h-40 bg-muted sm:h-56">
          <Image
            src={`${process.env.NEXT_PUBLIC_API_URL}${restaurant.imageUrl}`}
            alt=""
            fill
            unoptimized
            priority
            sizes="(min-width: 1152px) 1152px, 100vw"
            className="object-cover"
          />
        </div>
      )}
      <div className="flex flex-col gap-2 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold">{restaurant.name}</h1>
          {!restaurant.isOpen && <Badge variant="secondary">{t('closed')}</Badge>}
          {restaurant.isOpen && !restaurant.isAcceptingOrders && <Badge variant="secondary">{t('notAccepting')}</Badge>}
        </div>
        <p className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
          <StarIcon className="size-4 fill-current text-amber-500" aria-hidden />
          <span aria-hidden>
            {rating} ({restaurant.ratingCount})
          </span>
          <span className="sr-only">{t('rating', { rating, count: restaurant.ratingCount })}</span>
          {facts.map((fact) => (
            <span key={String(fact)}>· {fact}</span>
          ))}
        </p>
        {delivery.length > 0 && <p className="text-sm text-muted-foreground">{delivery.join(' · ')}</p>}
        <p className="flex items-center gap-1 text-sm text-muted-foreground">
          <MapPinIcon className="size-4" aria-hidden />
          {restaurant.addressText}
        </p>
        {restaurant.description && <p className="text-sm">{restaurant.description}</p>}
      </div>
    </section>
  );
}
