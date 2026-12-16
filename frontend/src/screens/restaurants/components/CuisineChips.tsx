'use client';

import { useTranslations } from 'next-intl';
import { buttonVariants } from '@/components/ui/button';
import { CUISINES, type Cuisine } from '@/entities/restaurant/restaurant.types';
import { cn } from '@/shared/lib/utils';

type CuisineChipsProps = {
  value: Cuisine | null;
  onChange: (value: Cuisine | null) => void;
};

export function CuisineChips({ value, onChange }: CuisineChipsProps) {
  const t = useTranslations('catalog');
  const options: (Cuisine | null)[] = [null, ...CUISINES];

  return (
    <div role="group" aria-label={t('cuisineFilter')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {options.map((cuisine) => {
        const active = cuisine === value;
        return (
          <button
            key={cuisine ?? 'all'}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(cuisine)}
            className={cn(
              buttonVariants({ variant: active ? 'default' : 'outline', size: 'sm' }),
              'h-8 shrink-0 rounded-full px-3.5',
            )}
          >
            {cuisine ? t(`cuisines.${cuisine}`) : t('allCuisines')}
          </button>
        );
      })}
    </div>
  );
}
