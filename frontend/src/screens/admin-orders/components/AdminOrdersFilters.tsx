'use client';

import { useTranslations } from 'next-intl';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { OrderStatus } from '@/entities/order/order.types';
import { cn } from '@/shared/lib/utils';
import type { AdminOrdersFilterState } from '../admin-orders.types';

type AdminOrdersFiltersProps = {
  filters: AdminOrdersFilterState;
  allStatuses: OrderStatus[];
  onChange: (patch: Partial<AdminOrdersFilterState>) => void;
};

export function AdminOrdersFilters({ filters, allStatuses, onChange }: AdminOrdersFiltersProps) {
  const t = useTranslations('admin.orders');
  const tStatus = useTranslations('order.status');

  const toggleStatus = (status: OrderStatus) => {
    const next = filters.status.includes(status)
      ? filters.status.filter((item) => item !== status)
      : [...filters.status, status];
    onChange({ status: next });
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-3">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="admin-orders-search">{t('filters.searchLabel')}</Label>
          <Input
            id="admin-orders-search"
            placeholder={t('filters.searchPlaceholder')}
            value={filters.q}
            onChange={(event) => onChange({ q: event.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="admin-orders-from">{t('filters.fromLabel')}</Label>
          <Input
            id="admin-orders-from"
            type="date"
            value={filters.from ?? ''}
            onChange={(event) => onChange({ from: event.target.value || null })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="admin-orders-to">{t('filters.toLabel')}</Label>
          <Input
            id="admin-orders-to"
            type="date"
            value={filters.to ?? ''}
            onChange={(event) => onChange({ to: event.target.value || null })}
          />
        </div>
      </div>

      <div role="group" aria-label={t('filters.statusLabel')} className="-mx-1 flex flex-wrap gap-2 px-1">
        {allStatuses.map((status) => {
          const active = filters.status.includes(status);
          return (
            <button
              key={status}
              type="button"
              aria-pressed={active}
              onClick={() => toggleStatus(status)}
              className={cn(
                buttonVariants({ variant: active ? 'default' : 'outline', size: 'sm' }),
                'h-8 rounded-full px-3.5',
              )}
            >
              {tStatus(status)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
