import { infiniteQueryOptions } from '@tanstack/react-query';
import { listAdminComplaints } from './admin-complaint.api';
import type { ComplaintStatus } from './admin-complaint.types';

export const adminComplaintKeys = {
  list: (status: ComplaintStatus) => ['admin-complaints', 'list', status] as const,
};

export function adminComplaintsListQuery(status: ComplaintStatus) {
  return infiniteQueryOptions({
    queryKey: adminComplaintKeys.list(status),
    queryFn: ({ pageParam }) => listAdminComplaints({ status, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}
