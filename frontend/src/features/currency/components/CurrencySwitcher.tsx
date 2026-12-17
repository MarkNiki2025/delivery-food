'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useEffect } from 'react';
import { cn } from '@/shared/lib/utils';
import { CURRENCIES, useCurrencyStore } from '../model/currency.store';
import { useCurrencySymbol } from '../hooks/useCurrencySymbol';

export function CurrencySwitcher() {
  const t = useTranslations('common');
  const current = useCurrencyStore((state) => state.currency);
  const setCurrency = useCurrencyStore((state) => state.setCurrency);
  const symbol = useCurrencySymbol();

  useEffect(() => {
    void useCurrencyStore.persist.rehydrate();
  }, []);

  return (
    <div
      role="group"
      aria-label={t('currency.label')}
      className="flex h-8 items-center rounded-full border bg-card px-1 text-sm"
    >
      {CURRENCIES.map((currency, index) => (
        <Fragment key={currency}>
          {index > 0 && <span aria-hidden className="h-4 w-px bg-border" />}
          <button
            type="button"
            aria-pressed={currency === current}
            aria-label={t(`currency.${currency}`)}
            title={t(`currency.${currency}`)}
            onClick={() => setCurrency(currency)}
            className={cn(
              'min-w-7 rounded-full px-2 py-0.5 font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
              currency === current ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {symbol(currency)}
          </button>
        </Fragment>
      ))}
    </div>
  );
}
