'use client';

import { StarIcon } from 'lucide-react';
import Image from 'next/image';
import { useFormatter, useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import type { Cuisine, RestaurantCard as RestaurantCardData } from '@/entities/restaurant/restaurant.types';
import { Link } from '@/i18n/navigation';
import { cn } from '@/shared/lib/utils';

const COVER_BY_CUISINE: Record<Cuisine, string> = {
  PIZZA: 'from-orange-300 to-orange-500',
  SUSHI: 'from-rose-300 to-rose-600',
  BURGERS: 'from-amber-200 to-amber-500',
  HEALTHY: 'from-emerald-200 to-emerald-500',
  DESSERTS: 'from-violet-300 to-violet-600',
  ASIAN: 'from-teal-200 to-green-500',
  ITALIAN: 'from-orange-300 to-red-500',
  MEXICAN: 'from-yellow-200 to-amber-500',
};

const KOPECKS_IN_HRYVNIA = 100;
const METERS_IN_KM = 1000;

export function RestaurantCard({ restaurant }: { restaurant: RestaurantCardData }) {
  const t = useTranslations('catalog');
  const format = useFormatter();
  const unavailable = !restaurant.isOpen || !restaurant.isAcceptingOrders;
  const rating = format.number(restaurant.ratingAvg, { maximumFractionDigits: 1 });

  const fee =
    restaurant.deliveryFee === null
      ? null
      : format.number(restaurant.deliveryFee / KOPECKS_IN_HRYVNIA, {
          style: 'currency',
          currency: 'UAH',
          currencyDisplay: 'narrowSymbol',
          maximumFractionDigits: 2,
          minimumFractionDigits: 0,
        });
  const distance =
    restaurant.distanceM === null
      ? null
      : format.number(restaurant.distanceM / METERS_IN_KM, {
          style: 'unit',
          unit: 'kilometer',
          maximumFractionDigits: 1,
        });

  return (
    <Link
      href={`/restaurants/${restaurant.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border bg-card outline-none transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div
        className={cn(
          'relative h-28 bg-gradient-to-br',
          COVER_BY_CUISINE[restaurant.cuisine],
          unavailable && 'grayscale',
        )}
      >
        {restaurant.imageUrl && (
          <Image
            src={`${process.env.NEXT_PUBLIC_API_URL}${restaurant.imageUrl}`}
            alt=""
            fill
            unoptimized
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
          />
        )}
        {restaurant.deliveryFee === 0 && !unavailable && (
          <Badge className="absolute top-2 left-2 bg-emerald-600 text-white">{t('freeDelivery')}</Badge>
        )}
        {unavailable && (
          <Badge variant="secondary" className="absolute top-2 left-2">
            {restaurant.isOpen ? t('notAccepting') : t('closed')}
          </Badge>
        )}
        {restaurant.eta && (
          <span className="absolute right-2 bottom-2 rounded-full bg-card px-2.5 py-0.5 text-xs font-semibold text-card-foreground">
            {t('eta', { min: restaurant.eta.min, max: restaurant.eta.max })}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1 p-4">
        <h2 className="font-semibold group-hover:text-primary">{restaurant.name}</h2>
        <p className="flex items-center gap-1 text-sm text-muted-foreground">
          {t(`cuisines.${restaurant.cuisine}`)} ·
          <StarIcon className="size-3.5 fill-current text-amber-500" aria-hidden />
          <span aria-hidden>{rating}</span>
          <span className="sr-only">
            {t('rating', { rating, count: restaurant.ratingCount })}
          </span>
        </p>
        {(fee || distance) && (
          <p className="text-sm text-muted-foreground">
            {[restaurant.deliveryFee === 0 ? t('freeDelivery') : fee && t('deliveryFee', { fee }), distance]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
      </div>
    </Link>
  );
}
