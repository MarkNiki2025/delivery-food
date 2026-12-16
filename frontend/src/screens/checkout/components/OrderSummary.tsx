'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { CartLine } from '@/features/cart/cart.types';

const KOPECKS_IN_HRYVNIA = 100;

type OrderSummaryProps = { restaurantName: string; lines: CartLine[]; subtotal: number };

export function OrderSummary({ restaurantName, lines, subtotal }: OrderSummaryProps) {
  const t = useTranslations('checkout');
  const format = useFormatter();
  const money = (kopecks: number) =>
    format.number(kopecks / KOPECKS_IN_HRYVNIA, {
      style: 'currency',
      currency: 'UAH',
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });

  return (
    <section aria-labelledby="summary-title" className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <div>
        <h2 id="summary-title" className="text-lg font-bold">
          {t('summaryTitle')}
        </h2>
        <p className="text-sm text-muted-foreground">{restaurantName}</p>
      </div>
      <ul className="flex flex-col gap-2 text-sm">
        {lines.map((line) => (
          <li key={line.key} className="flex justify-between gap-3">
            <span>
              {line.name} × {line.quantity}
              {line.options.length > 0 && (
                <span className="block text-xs text-muted-foreground">
                  {line.options.map((option) => option.name).join(', ')}
                </span>
              )}
            </span>
            <span className="shrink-0">{money(line.unitPrice * line.quantity)}</span>
          </li>
        ))}
      </ul>
      <dl className="flex flex-col gap-2 border-t pt-4 text-sm">
        <div className="flex justify-between">
          <dt>{t('dishes')}</dt>
          <dd>{money(subtotal)}</dd>
        </div>
        <div className="flex justify-between text-muted-foreground">
          <dt>{t('delivery')}</dt>
          <dd>{t('calculatedLater')}</dd>
        </div>
      </dl>
      <Button size="lg" disabled>
        {t('placeOrder')}
      </Button>
    </section>
  );
}
