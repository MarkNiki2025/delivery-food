'use client';

import { useLocale } from 'next-intl';
import { useCallback } from 'react';
import type { Currency } from '../model/currency.store';

export function useCurrencySymbol() {
  const locale = useLocale();
  return useCallback(
    (currency: Currency) =>
      new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })
        .formatToParts(0)
        .find((part) => part.type === 'currency')?.value ?? currency,
    [locale],
  );
}
