'use client';

import { ShoppingBagIcon, XIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useAuthStore } from '@/features/auth/model/auth.store';
import { Link } from '@/i18n/navigation';
import { selectItemsCount, selectSubtotal, useCartStore } from '../model/cart.store';
import { CartLineRow } from './CartLineRow';

const KOPECKS_IN_HRYVNIA = 100;

export function CartSheet() {
  const t = useTranslations('cart');
  const role = useAuthStore((state) => state.user?.role);
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const count = useCartStore(selectItemsCount);
  const subtotal = useCartStore(selectSubtotal);
  const restaurant = useCartStore((state) => state.restaurant);
  const lines = useCartStore((state) => state.lines);
  const clear = useCartStore((state) => state.clear);

  useEffect(() => {
    void useCartStore.persist.rehydrate();
  }, []);

  if (role && role !== 'CLIENT') return null;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className={buttonVariants({ variant: 'outline', size: 'sm', className: 'rounded-full' })}>
        <ShoppingBagIcon aria-hidden />
        <span className="sr-only sm:not-sr-only">{t('open')}</span>
        {count > 0 && (
          <span className="rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
            <span aria-hidden>{count}</span>
            <span className="sr-only">{t('itemsCount', { count })}</span>
          </span>
        )}
      </SheetTrigger>
      <SheetContent side="right" showCloseButton={false} className="w-full sm:max-w-md">
        <SheetHeader className="flex-row items-center justify-between border-b">
          <SheetTitle className="text-lg font-bold">{t('title')}</SheetTitle>
          <SheetClose render={<Button variant="ghost" size="icon-sm" />}>
            <XIcon aria-hidden />
            <span className="sr-only">{t('close')}</span>
          </SheetClose>
        </SheetHeader>
        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
            <ShoppingBagIcon className="size-10 text-muted-foreground" aria-hidden />
            <p className="font-medium">{t('empty')}</p>
            <SheetDescription>{t('emptyHint')}</SheetDescription>
          </div>
        ) : (
          <>
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4">
              {restaurant && (
                <div className="flex items-center justify-between gap-2">
                  <SheetDescription>
                    {t.rich('from', {
                      name: restaurant.name,
                      link: (chunks) => (
                        <Link
                          href={`/restaurants/${restaurant.slug}`}
                          onClick={() => setOpen(false)}
                          className="font-medium text-foreground underline-offset-4 hover:underline"
                        >
                          {chunks}
                        </Link>
                      ),
                    })}
                  </SheetDescription>
                  <Button variant="ghost" size="sm" onClick={clear}>
                    {t('clear')}
                  </Button>
                </div>
              )}
              <ul>
                {lines.map((line) => (
                  <CartLineRow key={line.key} line={line} />
                ))}
              </ul>
            </div>
            <SheetFooter className="gap-3 border-t">
              <div className="flex items-center justify-between font-semibold">
                <span>{t('subtotal')}</span>
                <span>
                  {format.number(subtotal / KOPECKS_IN_HRYVNIA, {
                    style: 'currency',
                    currency: 'UAH',
                    currencyDisplay: 'narrowSymbol',
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{t('subtotalHint')}</p>
              <Link href="/checkout" onClick={() => setOpen(false)} className={buttonVariants({ size: 'lg' })}>
                {t('checkout')}
              </Link>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
