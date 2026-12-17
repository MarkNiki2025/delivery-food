import { queryOptions } from '@tanstack/react-query';
import { getFxRates } from './fx.api';

const HOUR_MS = 60 * 60 * 1000;

export const fxKeys = {
  rates: ['fx', 'rates'] as const,
};

export function fxRatesQuery(enabled: boolean) {
  return queryOptions({
    queryKey: fxKeys.rates,
    queryFn: getFxRates,
    enabled,
    staleTime: HOUR_MS,
  });
}
