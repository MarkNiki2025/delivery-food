'use client';

import { useMemo } from 'react';
import type { QuoteRequest } from '@/entities/order/order.types';
import { useCartStore } from '@/features/cart/model/cart.store';
import { useDeliveryAddressStore } from '@/features/delivery-address/model/delivery-address.store';

export function useQuoteRequest(promoCode: string | null): QuoteRequest | null {
  const restaurant = useCartStore((state) => state.restaurant);
  const lines = useCartStore((state) => state.lines);
  const lat = useDeliveryAddressStore((state) => state.address.lat);
  const lng = useDeliveryAddressStore((state) => state.address.lng);

  return useMemo(() => {
    if (!restaurant || lines.length === 0) return null;
    return {
      restaurantId: restaurant.id,
      location: { lat, lng },
      items: lines.map((line) => ({
        menuItemId: line.menuItemId,
        quantity: line.quantity,
        optionIds: line.options.map((option) => option.id),
      })),
      ...(promoCode && { promoCode }),
    };
  }, [restaurant, lines, lat, lng, promoCode]);
}
