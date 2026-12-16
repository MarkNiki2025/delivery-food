'use client';

import { ShoppingBagIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { buttonVariants } from '@/components/ui/button';
import { selectSubtotal, useCartStore } from '@/features/cart/model/cart.store';
import { Link } from '@/i18n/navigation';
import { AddressSection } from './components/AddressSection';
import { OrderSummary } from './components/OrderSummary';

export function CheckoutScreen() {
  const t = useTranslations('checkout');
  const restaurant = useCartStore((state) => state.restaurant);
  const lines = useCartStore((state) => state.lines);
  const subtotal = useCartStore(selectSubtotal);

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      {lines.length === 0 || !restaurant ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-10 text-center">
          <ShoppingBagIcon className="size-10 text-muted-foreground" aria-hidden />
          <p className="font-medium">{t('emptyCart')}</p>
          <Link href="/restaurants" className={buttonVariants({ variant: 'outline' })}>
            {t('toRestaurants')}
          </Link>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_22rem]">
          <AddressSection />
          <OrderSummary restaurantName={restaurant.name} lines={lines} subtotal={subtotal} />
        </div>
      )}
    </main>
  );
}
