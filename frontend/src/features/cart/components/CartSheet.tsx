'use client';

import { ShoppingBagIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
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
import { selectItemsCount, useCartStore } from '../model/cart.store';

export function CartSheet() {
  const t = useTranslations('cart');
  const role = useAuthStore((state) => state.user?.role);
  const count = useCartStore(selectItemsCount);

  useEffect(() => {
    void useCartStore.persist.rehydrate();
  }, []);

  if (role && role !== 'CLIENT') return null;

  return (
    <Sheet>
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
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
          <ShoppingBagIcon className="size-10 text-muted-foreground" aria-hidden />
          <p className="font-medium">{t('empty')}</p>
          <SheetDescription>{t('emptyHint')}</SheetDescription>
        </div>
        <SheetFooter className="border-t">
          <Button size="lg" disabled>
            {t('checkout')}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
