'use client';

import { MinusIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { useMoney } from '@/features/currency/hooks/useMoney';
import type { CartLine } from '../cart.types';
import { MAX_QUANTITY, useCartStore } from '../model/cart.store';

export function CartLineRow({ line }: { line: CartLine }) {
  const t = useTranslations('cart');
  const money = useMoney();
  const setQuantity = useCartStore((state) => state.setQuantity);
  const removeLine = useCartStore((state) => state.removeLine);
  const total = money(line.unitPrice * line.quantity);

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
