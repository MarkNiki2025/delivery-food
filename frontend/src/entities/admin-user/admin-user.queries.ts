import { infiniteQueryOptions } from '@tanstack/react-query';
import { listAdminUsers } from './admin-user.api';
import type { AdminUsersListParams } from './admin-user.types';

export const adminUserKeys = {
  all: ['admin-users'] as const,
  list: (params: Omit<AdminUsersListParams, 'cursor'>) => [...adminUserKeys.all, 'list', params] as const,
};

export function adminUsersListQuery(params: Omit<AdminUsersListParams, 'cursor'>) {
  return infiniteQueryOptions({
    queryKey: adminUserKeys.list(params),
    queryFn: ({ pageParam }) => listAdminUsers({ ...params, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}
