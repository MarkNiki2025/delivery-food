'use client';

import { useTranslations } from 'next-intl';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Role } from '@/features/auth/auth.types';
import { cn } from '@/shared/lib/utils';
import type { AdminUsersFilterState } from '../admin-users.types';

type AdminUsersFiltersProps = {
  filters: AdminUsersFilterState;
  allRoles: Role[];
  onChange: (patch: Partial<AdminUsersFilterState>) => void;
};

export function AdminUsersFilters({ filters, allRoles, onChange }: AdminUsersFiltersProps) {
  const t = useTranslations('admin.users');
  const tRole = useTranslations('admin.users.roles');

  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="admin-users-search">{t('filters.searchLabel')}</Label>
        <Input
          id="admin-users-search"
          placeholder={t('filters.searchPlaceholder')}
          value={filters.q}
          onChange={(event) => onChange({ q: event.target.value })}
        />
      </div>

      <div role="group" aria-label={t('filters.roleLabel')} className="-mx-1 flex flex-wrap gap-2 px-1">
        {allRoles.map((role) => {
          const active = filters.role === role;
          return (
            <button
              key={role}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ role: active ? null : role })}
              className={cn(
                buttonVariants({ variant: active ? 'default' : 'outline', size: 'sm' }),
                'h-8 rounded-full px-3.5',
              )}
            >
              {tRole(role)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
