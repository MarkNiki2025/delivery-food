'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import type { Role } from '@/features/auth/auth.types';
import { usePathname, useRouter } from '@/i18n/navigation';
import type { AdminUsersFilterState } from '../admin-users.types';

const ALL_ROLES: Role[] = ['CLIENT', 'RESTAURANT', 'COURIER', 'ADMIN'];

function isRole(value: string): value is Role {
  return (ALL_ROLES as readonly string[]).includes(value);
}

function parseFilters(params: URLSearchParams): AdminUsersFilterState {
  const role = params.get('role');
  return {
    q: params.get('q')?.slice(0, 100) ?? '',
    role: role && isRole(role) ? role : null,
  };
}

function toQuery(filters: AdminUsersFilterState): Record<string, string> {
  const query: Record<string, string> = {};
  if (filters.q) query.q = filters.q;
  if (filters.role) query.role = filters.role;
  return query;
}

export function useAdminUsersFilters() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const filters = useMemo(() => parseFilters(new URLSearchParams(searchParams.toString())), [searchParams]);

  const setFilters = useCallback(
    (patch: Partial<AdminUsersFilterState>) => {
      const href = { pathname, query: toQuery({ ...filters, ...patch }) };
      const typing = Object.keys(patch).every((key) => key === 'q');
      if (typing) router.replace(href, { scroll: false });
      else router.push(href, { scroll: false });
    },
    [router, pathname, filters],
  );

  const isFiltered = Object.keys(toQuery(filters)).length > 0;

  return { filters, setFilters, isFiltered, allRoles: ALL_ROLES };
}
