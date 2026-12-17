import { queryOptions } from '@tanstack/react-query';
import { getCourierMe } from './courier.api';

const POLL_MS = 3000;

export const courierKeys = {
  me: ['courier', 'me'] as const,
};

export function courierMeQuery() {
  return queryOptions({
    queryKey: courierKeys.me,
    queryFn: getCourierMe,
    refetchInterval: (query) => (query.state.data?.isOnline ? POLL_MS : false),
    staleTime: 0,
  });
}
