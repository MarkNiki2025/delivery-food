'use client';

import { useQuery } from '@tanstack/react-query';
import { useFormatter } from 'next-intl';
import { useCallback } from 'react';
import { fxRatesQuery } from '@/entities/fx/fx.queries';
import { useCurrencyStore } from '../model/currency.store';

const KOPECKS_IN_HRYVNIA = 100;

export function useMoney() {
  const format = useFormatter();
  const currency = useCurrencyStore((state) => state.currency);
  const { data: fx } = useQuery(fxRatesQuery(currency !== 'UAH'));
  const rate = currency === 'UAH' ? null : fx?.rates[currency];

  return useCallback(
    (kopecks: number) => {
      const hryvnias = kopecks / KOPECKS_IN_HRYVNIA;
      if (!rate) {
        return format.number(hryvnias, {
          style: 'currency',
          currency: 'UAH',
          currencyDisplay: 'narrowSymbol',
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        });
      }
      const amount = format.number(hryvnias / rate, {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      return `≈ ${amount}`;
    },
    [format, currency, rate],
  );
}
