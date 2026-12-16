'use client';

import { MinusIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { CartLine } from '../cart.types';
import { MAX_QUANTITY, useCartStore } from '../model/cart.store';

const KOPECKS_IN_HRYVNIA = 100;

export function CartLineRow({ line }: { line: CartLine }) {
  const t = useTranslations('cart');
  const format = useFormatter();
  const setQuantity = useCartStore((state) => state.setQuantity);
  const removeLine = useCartStore((state) => state.removeLine);
  const total = format.number((line.unitPrice * line.quantity) / KOPECKS_IN_HRYVNIA, {
    style: 'currency',
    currency: 'UAH',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  return (
    <li className="flex flex-col gap-2 border-b py-3 last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <p className="font-medium">{line.name}</p>
          {line.options.length > 0 && (
            <p className="text-xs text-muted-foreground">{line.options.map((option) => option.name).join(', ')}</p>
          )}
        </div>
        <p className="shrink-0 font-semibold">{total}</p>
      </div>
      <div className="flex items-center justify-between">
        <div role="group" aria-label={t('quantityOf', { name: line.name })} className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={t('decrease', { name: line.name })}
            onClick={() => (line.quantity > 1 ? setQuantity(line.key, line.quantity - 1) : removeLine(line.key))}
          >
            <MinusIcon aria-hidden />
          </Button>
          <output aria-live="polite" className="w-6 text-center font-semibold">
            {line.quantity}
          </output>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={t('increase', { name: line.name })}
            disabled={line.quantity >= MAX_QUANTITY}
            onClick={() => setQuantity(line.key, line.quantity + 1)}
          >
            <PlusIcon aria-hidden />
          </Button>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label={t('remove', { name: line.name })} onClick={() => removeLine(line.key)}>
          <Trash2Icon aria-hidden />
        </Button>
      </div>
    </li>
  );
}
