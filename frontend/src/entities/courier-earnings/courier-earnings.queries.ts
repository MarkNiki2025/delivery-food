import { queryOptions } from '@tanstack/react-query';
import { getCourierEarnings } from './courier-earnings.api';

export function courierEarningsQuery() {
  return queryOptions({
    queryKey: ['courier-earnings'] as const,
    queryFn: getCourierEarnings,
  });
}
