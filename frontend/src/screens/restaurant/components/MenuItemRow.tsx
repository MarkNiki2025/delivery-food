'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import type { MenuItem } from '@/entities/restaurant/restaurant.types';
import { cn } from '@/shared/lib/utils';
import { useMoney } from '../hooks/useMoney';

export function MenuItemRow({ item }: { item: MenuItem }) {
  const t = useTranslations('restaurant');
  const money = useMoney();

  return (
    <article
      className={cn('flex items-start justify-between gap-4 rounded-2xl border bg-card p-4', !item.isAvailable && 'opacity-60')}
    >
      {item.imageUrl && (
        <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-muted sm:size-24">
          <Image
            src={`${process.env.NEXT_PUBLIC_API_URL}${item.imageUrl}`}
            alt=""
            fill
            unoptimized
            sizes="96px"
            className="object-cover"
          />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-1">
        <h3 className="font-semibold">{item.name}</h3>
        {item.description && <p className="text-sm text-muted-foreground">{item.description}</p>}
        {!item.isAvailable && (
          <Badge variant="secondary" className="w-fit">
            {t('outOfStock')}
          </Badge>
        )}
      </div>
      <p className="shrink-0 font-semibold">{money(item.price)}</p>
    </article>
  );
}
