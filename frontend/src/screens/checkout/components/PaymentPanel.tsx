'use client';

import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import type { Stripe, StripeElements } from '@stripe/stripe-js';
import { LockIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getStripe } from '@/shared/lib/stripe';
import { useMoney } from '@/screens/restaurant/hooks/useMoney';
import { STRIPE_FONTS, useStripeAppearance } from '../hooks/useStripeAppearance';

export type PayContext = { stripe: Stripe; elements: StripeElements };

type PaymentPanelProps = {
  amount: number | undefined;
  blocked: boolean;
  submitting: boolean;
  error: string | null;
  onPay: (context: PayContext) => void;
};

const stripePromise = getStripe();

export function PaymentPanel(props: PaymentPanelProps) {
  const t = useTranslations('checkout');
  const appearance = useStripeAppearance();
  const amount = props.amount ?? 0;
  const ready = amount > 0 && appearance !== null;

  return (
    <section aria-labelledby="payment-title" className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <h2 id="payment-title" className="text-lg font-bold">
        {t('paymentTitle')}
      </h2>
      {ready ? (
        <Elements
          stripe={stripePromise}
          options={{
            mode: 'payment',
            amount,
            currency: 'uah',
            locale: 'en',
            appearance,
            fonts: STRIPE_FONTS,
          }}
        >
          <PaymentForm {...props} amount={amount} />
        </Elements>
      ) : (
        <div aria-busy="true" className="flex flex-col gap-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )}
    </section>
  );
}

function PaymentForm({ amount, blocked, submitting, error, onPay }: PaymentPanelProps & { amount: number }) {
  const t = useTranslations('checkout');
  const money = useMoney();
  const stripe = useStripe();
  const elements = useElements();
  const [complete, setComplete] = useState(false);
  const [checking, setChecking] = useState(false);
  const [stripeError, setStripeError] = useState<string | null>(null);
  const busy = checking || submitting;

  const pay = async () => {
    if (!stripe || !elements) return;
    setStripeError(null);
    setChecking(true);
    const { error: submitError } = await elements.submit();
    setChecking(false);
    if (submitError) {
      if (submitError.type !== 'validation_error') setStripeError(submitError.message ?? t('paymentFailed'));
      return;
    }
    onPay({ stripe, elements });
  };

  const shownError = stripeError ?? error;

  return (
    <div className="flex flex-col gap-3">
      <PaymentElement
        options={{ layout: 'tabs', wallets: { applePay: 'never', googlePay: 'never' } }}
        onChange={(event) => setComplete(event.complete)}
      />
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <LockIcon className="size-3.5" aria-hidden />
        {t('paymentNote')}
      </p>
      <Button type="button" size="lg" disabled={!stripe || blocked || busy} aria-disabled={!complete || undefined} onClick={pay}>
        {busy ? t('paying') : t('payButton', { amount: money(amount) })}
      </Button>
      {shownError && (
        <p role="alert" className="text-sm text-destructive">
          {shownError}
        </p>
      )}
    </div>
  );
}
