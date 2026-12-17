'use client';

import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { useQuery } from '@tanstack/react-query';
import { LockIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { orderPaymentQuery } from '@/entities/order/order.queries';
import { toApiError } from '@/shared/api/api-error';
import { getStripe } from '@/shared/lib/stripe';
import { useHryvnias } from '@/features/currency/hooks/useMoney';
import { STRIPE_FONTS, useStripeAppearance } from '../hooks/useStripeAppearance';

type PaymentPanelProps = { orderId: string; amount: number; onPaid: () => void };

const stripePromise = getStripe();
const PAID_INTENT_STATUSES = new Set(['succeeded', 'processing']);

export function PaymentPanel({ orderId, amount, onPaid }: PaymentPanelProps) {
  const t = useTranslations('order.payment');
  const tErrors = useTranslations('errors');
  const tOrder = useTranslations('order');
  const appearance = useStripeAppearance();
  const payment = useQuery(orderPaymentQuery(orderId));
  const clientSecret = payment.data?.clientSecret;
  const intent = useQuery({
    queryKey: ['stripe', 'intent-status', clientSecret],
    queryFn: async () => {
      const stripe = await stripePromise;
      if (!stripe || !clientSecret) return null;
      const { paymentIntent } = await stripe.retrievePaymentIntent(clientSecret);
      return paymentIntent?.status ?? null;
    },
    enabled: clientSecret !== undefined,
    staleTime: 0,
  });
  const alreadyPaid = intent.data ? PAID_INTENT_STATUSES.has(intent.data) : false;

  useEffect(() => {
    if (alreadyPaid) onPaid();
  }, [alreadyPaid, onPaid]);

  return (
    <section aria-labelledby="payment-title" className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <h2 id="payment-title" className="text-lg font-bold">
        {t('title')}
      </h2>
      {payment.isError ? (
        <div role="alert" className="flex flex-col gap-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          <p>{tErrors(toApiError(payment.error).code)}</p>
          {toApiError(payment.error).status !== 409 && (
            <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => payment.refetch()}>
              {tOrder('retry')}
            </Button>
          )}
        </div>
      ) : clientSecret && intent.isSuccess && !alreadyPaid && appearance ? (
        <Elements
          key={clientSecret}
          stripe={stripePromise}
          options={{ clientSecret, appearance, fonts: STRIPE_FONTS, locale: 'en' }}
        >
          <PaymentForm amount={amount} onPaid={onPaid} />
        </Elements>
      ) : (
        <div aria-busy="true" className="flex flex-col gap-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Button type="button" size="lg" disabled>
            {t('payNoAmount')}
          </Button>
        </div>
      )}
    </section>
  );
}

type PaymentFormProps = { amount: number; onPaid: () => void };

function PaymentForm({ amount, onPaid }: PaymentFormProps) {
  const t = useTranslations('order.payment');
  const money = useHryvnias();
  const stripe = useStripe();
  const elements = useElements();
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = async () => {
    if (!stripe || !elements) return;
    setError(null);
    setPaying(true);
    const result = await stripe.confirmPayment({
      elements,
      redirect: 'if_required',
      confirmParams: { return_url: window.location.href },
    });
    setPaying(false);
    if (result.error) {
      if (result.error.type !== 'validation_error') setError(result.error.message ?? t('failed'));
      return;
    }
    if (PAID_INTENT_STATUSES.has(result.paymentIntent.status)) onPaid();
  };

  return (
    <div className="flex flex-col gap-3">
      <PaymentElement options={{ layout: 'tabs', wallets: { applePay: 'never', googlePay: 'never', link: 'never' } }} />
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <LockIcon className="size-3.5" aria-hidden />
        {t('note')}
      </p>
      <Button type="button" size="lg" disabled={!stripe || !elements || paying} onClick={pay}>
        {paying ? t('paying') : t('pay', { amount: money(amount) })}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
