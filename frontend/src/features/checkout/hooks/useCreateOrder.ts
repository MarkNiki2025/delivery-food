'use client';

import { useMutation } from '@tanstack/react-query';
import { useRef } from 'react';
import { createOrder } from '@/entities/order/order.api';
import type { CreateOrderRequest } from '@/entities/order/order.types';
import { useCartStore } from '@/features/cart/model/cart.store';
import { uuidV4 } from '@/shared/lib/uuid';
import { useRouter } from '@/i18n/navigation';

export function useCreateOrder() {
  const router = useRouter();
  const clearCart = useCartStore((state) => state.clear);
  const attempt = useRef<{ body: string; key: string } | null>(null);

  const keyFor = (body: CreateOrderRequest) => {
    const serialized = JSON.stringify(body);
    if (attempt.current?.body !== serialized) {
      attempt.current = { body: serialized, key: uuidV4() };
    }
    return attempt.current.key;
  };

  return useMutation({
    mutationFn: (body: CreateOrderRequest) => createOrder(body, keyFor(body)),
    onSuccess: (order) => {
      attempt.current = null;
      clearCart();
      router.replace(`/orders/${order.id}`);
    },
  });
}
