'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import type { CartLineDraft, CartRestaurant } from '../cart.types';
import { useCartStore } from '../model/cart.store';

type PendingAdd = { restaurant: CartRestaurant; draft: CartLineDraft };

export function useAddToCart() {
  const t = useTranslations('cart');
  const cartRestaurant = useCartStore((state) => state.restaurant);
  const hasLines = useCartStore((state) => state.lines.length > 0);
  const addLine = useCartStore((state) => state.addLine);
  const [pending, setPending] = useState<PendingAdd | null>(null);

  const commit = ({ restaurant, draft }: PendingAdd) => {
    addLine(restaurant, draft);
    toast.success(t('added', { name: draft.name }), { id: 'cart-added' });
  };

  const add = (restaurant: CartRestaurant, draft: CartLineDraft) => {
    if (hasLines && cartRestaurant && cartRestaurant.id !== restaurant.id) {
      setPending({ restaurant, draft });
      return;
    }
    commit({ restaurant, draft });
  };

  const confirmReplace = () => {
    if (pending) commit(pending);
    setPending(null);
  };

  const cancelReplace = () => setPending(null);

  return { add, replaceFrom: pending ? cartRestaurant : null, confirmReplace, cancelReplace };
}
