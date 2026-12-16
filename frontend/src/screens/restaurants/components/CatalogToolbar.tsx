'use client';

import { ChevronDownIcon, SearchIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import type { RestaurantsSort } from '@/entities/restaurant/restaurant.types';
import { cn } from '@/shared/lib/utils';
import { FAST_DELIVERY_MINUTES } from '../hooks/useCatalogFilters';
import type { CatalogFilters } from '../restaurants.types';

const SORTS: RestaurantsSort[] = ['distance', 'rating'];

type CatalogToolbarProps = {
  search: string;
  onSearchChange: (value: string) => void;
  filters: CatalogFilters;
  onChange: (patch: Partial<CatalogFilters>) => void;
};

function TogglePill({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        buttonVariants({ variant: pressed ? 'default' : 'outline', size: 'sm' }),
        'h-9 rounded-full px-3.5',
      )}
    >
      {children}
    </button>
  );
}

export function CatalogToolbar({ search, onSearchChange, filters, onChange }: CatalogToolbarProps) {
  const t = useTranslations('catalog');

  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center">
      <div className="relative flex-1">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={t('searchPlaceholder')}
          aria-label={t('searchLabel')}
          maxLength={100}
          className="h-10 bg-card pl-9"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <TogglePill pressed={filters.openNow} onClick={() => onChange({ openNow: !filters.openNow })}>
          {t('openNow')}
        </TogglePill>
        <TogglePill
          pressed={filters.maxEta !== null}
          onClick={() => onChange({ maxEta: filters.maxEta === null ? FAST_DELIVERY_MINUTES : null })}
        >
          {t('maxEta', { minutes: FAST_DELIVERY_MINUTES })}
        </TogglePill>
        <DropdownMenu>
          <DropdownMenuTrigger className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-9 rounded-full px-3.5')}>
            {t('sortLabel', { value: t(`sort.${filters.sort}`) })}
            <ChevronDownIcon aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuRadioGroup value={filters.sort} onValueChange={(value: RestaurantsSort) => onChange({ sort: value })}>
              {SORTS.map((sort) => (
                <DropdownMenuRadioItem key={sort} value={sort}>
                  {t(`sort.${sort}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
