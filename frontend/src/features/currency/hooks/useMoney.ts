'use client';

import { useFormatter } from 'next-intl';
import { useCallback } from 'react';
import { useCurrencyStore } from '../model/currency.store';

const KOPECKS_IN_HRYVNIA = 100;

export function useMoney() {
  const format = useFormatter();
  const currency = useCurrencyStore((state) => state.currency);
  return useCallback(
    (kopecks: number) =>
      format.number(kopecks / KOPECKS_IN_HRYVNIA, {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }),
    [format, currency],
  );
}
