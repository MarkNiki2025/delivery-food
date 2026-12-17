'use client';

import { useQuery } from '@tanstack/react-query';
import { useFormatter } from 'next-intl';
import { useCallback } from 'react';
import { fxRatesQuery } from '@/entities/fx/fx.queries';
import { type Currency, useCurrencyStore } from '../model/currency.store';

const KOPECKS_IN_HRYVNIA = 100;

export function useHryvnias() {
  const format = useFormatter();
  return useCallback(
    (kopecks: number) =>
      format.number(kopecks / KOPECKS_IN_HRYVNIA, {
        style: 'currency',
        currency: 'UAH',
        currencyDisplay: 'narrowSymbol',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }),
    [format],
  );
}

export function useApproxMoney(currency: string, rate: number | null | undefined) {
  const format = useFormatter();
  return useCallback(
    (kopecks: number) => {
      if (currency === 'UAH' || !rate) return null;
      const amount = format.number(kopecks / KOPECKS_IN_HRYVNIA / rate, {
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

export function useCurrentRate(): { currency: Currency; rate: number | null } {
  const currency = useCurrencyStore((state) => state.currency);
  const { data: fx } = useQuery(fxRatesQuery(currency !== 'UAH'));
  return { currency, rate: currency === 'UAH' ? null : (fx?.rates[currency] ?? null) };
}

export function useMoney() {
  const { currency, rate } = useCurrentRate();
  const hryvnias = useHryvnias();
  const approx = useApproxMoney(currency, rate);
  return useCallback((kopecks: number) => approx(kopecks) ?? hryvnias(kopecks), [approx, hryvnias]);
}
