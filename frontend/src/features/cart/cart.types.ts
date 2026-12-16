export type CartRestaurant = { id: string; slug: string; name: string };

export type CartLineOption = { id: string; name: string };

export type CartLine = {
  key: string;
  menuItemId: string;
  name: string;
  unitPrice: number;
  options: CartLineOption[];
  quantity: number;
};

export type CartLineDraft = Omit<CartLine, 'key'>;
