import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { CartLine, CartLineDraft, CartRestaurant } from '../cart.types';

export const MAX_QUANTITY = 50;

type CartState = {
  restaurant: CartRestaurant | null;
  lines: CartLine[];
  addLine: (restaurant: CartRestaurant, draft: CartLineDraft) => void;
  setQuantity: (key: string, quantity: number) => void;
  removeLine: (key: string) => void;
  clear: () => void;
};

export function lineKey(menuItemId: string, optionIds: string[]) {
  return [menuItemId, ...[...optionIds].sort()].join(':');
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      restaurant: null,
      lines: [],
      addLine: (restaurant, draft) =>
        set((state) => {
          const key = lineKey(
            draft.menuItemId,
            draft.options.map((option) => option.id),
          );
          const sameRestaurant = state.restaurant?.id === restaurant.id;
          const lines = sameRestaurant ? state.lines : [];
          const existing = lines.find((line) => line.key === key);
          return {
            restaurant,
            lines: existing
              ? lines.map((line) =>
                  line.key === key ? { ...line, quantity: Math.min(MAX_QUANTITY, line.quantity + draft.quantity) } : line,
                )
              : [...lines, { ...draft, key }],
          };
        }),
      setQuantity: (key, quantity) =>
        set((state) => ({
          lines: state.lines.map((line) =>
            line.key === key ? { ...line, quantity: Math.min(MAX_QUANTITY, Math.max(1, quantity)) } : line,
          ),
        })),
      removeLine: (key) =>
        set((state) => {
          const lines = state.lines.filter((line) => line.key !== key);
          return { lines, restaurant: lines.length > 0 ? state.restaurant : null };
        }),
      clear: () => set({ restaurant: null, lines: [] }),
    }),
    {
      name: 'quickbite-cart',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ restaurant: state.restaurant, lines: state.lines }),
      skipHydration: true,
    },
  ),
);

export function selectItemsCount(state: CartState) {
  return state.lines.reduce((sum, line) => sum + line.quantity, 0);
}

export function selectSubtotal(state: CartState) {
  return state.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
}
