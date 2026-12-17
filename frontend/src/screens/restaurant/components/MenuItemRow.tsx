'use client';

import { PlusIcon } from 'lucide-react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { MenuItem } from '@/entities/restaurant/restaurant.types';
import { cn } from '@/shared/lib/utils';
import { useMoney } from '@/features/currency/hooks/useMoney';

type MenuItemRowProps = { item: MenuItem; onAdd?: (item: MenuItem) => void };

export function MenuItemRow({ item, onAdd }: MenuItemRowProps) {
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
      <div className="flex shrink-0 flex-col items-end justify-between gap-3 self-stretch">
        <p className="font-semibold">{money(item.price)}</p>
        {onAdd && item.isAvailable && (
          <Button
            size="icon"
            className="rounded-full"
            aria-label={item.optionGroups.length > 0 ? t('chooseOptions', { name: item.name }) : t('addToCart', { name: item.name })}
            onClick={() => onAdd(item)}
          >
            <PlusIcon aria-hidden />
          </Button>
        )}
      </div>
    </article>
  );
}
