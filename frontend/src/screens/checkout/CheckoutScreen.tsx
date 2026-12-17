'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { ShoppingBagIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { buttonVariants } from '@/components/ui/button';
import { quoteQuery } from '@/entities/order/order.queries';
import { useCartStore } from '@/features/cart/model/cart.store';
import { PromoRejectedError, useApplyPromo } from '@/features/checkout/hooks/useApplyPromo';
import { useCreateOrder } from '@/features/checkout/hooks/useCreateOrder';
import { useQuoteRequest } from '@/features/checkout/hooks/useQuoteRequest';
import { useCurrencyStore } from '@/features/currency/model/currency.store';
import { useDeliveryAddressStore } from '@/features/delivery-address/model/delivery-address.store';
import { Link } from '@/i18n/navigation';
import type { CheckoutFormValues } from './checkout.types';
import { AddressSection } from './components/AddressSection';
import { OrderSummary } from './components/OrderSummary';
import { PromoCodeField } from './components/PromoCodeField';

export function CheckoutScreen() {
  const t = useTranslations('checkout');
  const restaurant = useCartStore((state) => state.restaurant);
  const addressLabel = useDeliveryAddressStore((state) => state.address.label);
  const [promoCode, setPromoCode] = useState<string | null>(null);
  const request = useQuoteRequest(promoCode);
  const applyPromo = useApplyPromo(setPromoCode);
  const promoError = applyPromo.error
    ? applyPromo.error instanceof PromoRejectedError
      ? applyPromo.error.code
      : 'OTHER'
    : null;
  const quote = useQuery(quoteQuery(request));
  const createOrder = useCreateOrder();
  const currency = useCurrencyStore((state) => state.currency);

  const schema = useMemo(
    () =>
      z.object({
        apartment: z.string().trim().max(20, { error: t('apartmentTooLong') }),
        comment: z.string().trim().max(300, { error: t('commentTooLong') }),
      }),
    [t],
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CheckoutFormValues>({ resolver: zodResolver(schema), defaultValues: { apartment: '', comment: '' } });

  const submit = handleSubmit((values) => {
    if (!request) return;
    createOrder.mutate({
      ...request,
      addressText: addressLabel,
      ...(values.apartment && { addressApartment: values.apartment }),
      ...(values.comment && { addressComment: values.comment }),
      displayCurrency: currency,
    });
  });

  if (createOrder.isSuccess) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-6">
        <p aria-live="polite" className="text-muted-foreground">
          {t('redirecting')}
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      {!request || !restaurant ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-10 text-center">
          <ShoppingBagIcon className="size-10 text-muted-foreground" aria-hidden />
          <p className="font-medium">{t('emptyCart')}</p>
          <Link href="/restaurants" className={buttonVariants({ variant: 'outline' })}>
            {t('toRestaurants')}
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="grid items-start gap-4 lg:grid-cols-[1fr_22rem]">
          <AddressSection register={register} errors={errors} />
          <OrderSummary
            restaurantName={restaurant.name}
            quote={quote.data}
            quoteError={quote.error}
            quoteLoading={quote.isFetching}
            onRetry={() => quote.refetch()}
            submitError={createOrder.error}
            submitting={createOrder.isPending}
            promoField={
              <PromoCodeField
                appliedCode={promoCode}
                error={promoError}
                applying={applyPromo.isPending}
                onApply={(code) => {
                  if (request) applyPromo.mutate({ request, code });
                }}
                onRemove={() => {
                  setPromoCode(null);
                  applyPromo.reset();
                }}
              />
            }
          />
        </form>
      )}
    </main>
  );
}
