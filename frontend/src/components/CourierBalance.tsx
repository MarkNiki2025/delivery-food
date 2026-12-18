'use client';

import { useQuery } from '@tanstack/react-query';
import { WalletIcon } from 'lucide-react';
import { courierEarningsQuery } from '@/entities/courier-earnings/courier-earnings.queries';
import { useHryvnias } from '@/features/currency/hooks/useMoney';

export function CourierBalance() {
  const money = useHryvnias();
  const query = useQuery(courierEarningsQuery());

  if (!query.isSuccess) return null;

  return (
    <span className="flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm font-medium">
      <WalletIcon className="size-4 text-muted-foreground" aria-hidden />
      {money(query.data.balance)}
    </span>
  );
}
