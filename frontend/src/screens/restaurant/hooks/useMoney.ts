'use client';

import { useFormatter } from 'next-intl';
import { useCallback } from 'react';

const KOPECKS_IN_HRYVNIA = 100;

export function useMoney() {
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
