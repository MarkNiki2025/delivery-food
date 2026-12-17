'use client';

import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useApproxMoney, useCurrentRate, useHryvnias } from '@/features/currency/hooks/useMoney';
import type { Quote } from '@/entities/order/order.types';
import { toApiError } from '@/shared/api/api-error';

const METERS_IN_KM = 1000;

type OrderSummaryProps = {
  restaurantName: string;
  quote: Quote | undefined;
  quoteError: unknown;
  quoteLoading: boolean;
  onRetry: () => void;
  submitError: unknown;
  submitting: boolean;
  promoField: ReactNode;
};

export function OrderSummary({
  restaurantName,
  quote,
  quoteError,
  quoteLoading,
  onRetry,
  submitError,
  submitting,
  promoField,
}: OrderSummaryProps) {
  const t = useTranslations('checkout');
  const tErrors = useTranslations('errors');
  const format = useFormatter();
  const money = useHryvnias();
  const { currency, rate } = useCurrentRate();
  const approx = useApproxMoney(currency, rate)(quote?.total ?? 0);
  const quoteFailure = quoteError ? toApiError(quoteError) : null;
  const submitFailure = submitError ? toApiError(submitError) : null;
  const promoInvalid = quote?.promo?.applied === false;

  return (
    <section aria-labelledby="summary-title" className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <div>
        <h2 id="summary-title" className="text-lg font-bold">
          {t('summaryTitle')}
        </h2>
        <p className="text-sm text-muted-foreground">{restaurantName}</p>
      </div>

      {quoteFailure && (
        <div role="alert" className="flex flex-col gap-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          <p>{tErrors(quoteFailure.code)}</p>
          {quoteFailure.code === 'INTERNAL' || quoteFailure.code === 'NETWORK' ? (
            <Button type="button" variant="outline" size="sm" className="w-fit" onClick={onRetry}>
              {t('retry')}
            </Button>
          ) : null}
        </div>
      )}

      {quoteLoading && !quote && (
        <div aria-busy="true" className="flex flex-col gap-2">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
        </div>
      )}

      {quote && !quoteFailure && (
        <div aria-busy={quoteLoading} className="flex flex-col gap-4">
          <ul className="flex flex-col gap-2 text-sm">
            {quote.lines.map((line, index) => (
              <li key={`${line.menuItemId}-${index}`} className="flex justify-between gap-3">
                <span>
                  {line.name} × {line.quantity}
                  {line.options.length > 0 && (
                    <span className="block text-xs text-muted-foreground">
                      {line.options.map((option) => option.name).join(', ')}
                    </span>
                  )}
                </span>
                <span className="shrink-0">{money(line.lineTotal)}</span>
              </li>
            ))}
          </ul>
          {promoField}
          <dl className="flex flex-col gap-2 border-t pt-4 text-sm">
            <div className="flex justify-between">
              <dt>{t('dishes')}</dt>
              <dd>{money(quote.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>
                {t('deliveryWithDistance', {
                  distance: format.number(quote.distanceM / METERS_IN_KM, {
                    style: 'unit',
                    unit: 'kilometer',
                    maximumFractionDigits: 1,
                  }),
                })}
              </dt>
              <dd>{money(quote.deliveryFee)}</dd>
            </div>
            {quote.discount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <dt>{quote.promo ? t('promoDiscount', { code: quote.promo.code }) : t('discount')}</dt>
                <dd>−{money(quote.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between border-t pt-2 text-base font-bold">
              <dt>{t('total')}</dt>
              <dd>
                {money(quote.total)}
                {approx && <span className="font-normal text-muted-foreground"> ({approx})</span>}
              </dd>
            </div>
          </dl>
          {approx && <p className="text-sm text-muted-foreground">{t('payInHryvnias')}</p>}
          <p className="text-sm text-muted-foreground">{t('eta', { minutes: quote.etaMinutes })}</p>
        </div>
      )}

      {promoInvalid && (
        <p role="alert" className="text-sm text-destructive">
          {t('promoNoLongerValid')}
        </p>
      )}

      {submitFailure && (
        <p role="alert" className="text-sm text-destructive">
          {tErrors(submitFailure.code)}
        </p>
      )}

      <Button type="submit" size="lg" disabled={!quote || !!quoteFailure || promoInvalid || quoteLoading || submitting}>
        {submitting ? t('placing') : t('placeOrder')}
      </Button>
    </section>
  );
}
