import type auth from './i18n/messages/uk/auth.json';
import type cabinet from './i18n/messages/uk/cabinet.json';
import type courier from './i18n/messages/uk/courier.json';
import type admin from './i18n/messages/uk/admin.json';
import type cart from './i18n/messages/uk/cart.json';
import type catalog from './i18n/messages/uk/catalog.json';
import type checkout from './i18n/messages/uk/checkout.json';
import type common from './i18n/messages/uk/common.json';
import type errors from './i18n/messages/uk/errors.json';
import type order from './i18n/messages/uk/order.json';
import type restaurant from './i18n/messages/uk/restaurant.json';
import type { routing } from './i18n/routing';

declare module 'next-intl' {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: {
      common: typeof common;
      auth: typeof auth;
      errors: typeof errors;
      catalog: typeof catalog;
      restaurant: typeof restaurant;
      cart: typeof cart;
      checkout: typeof checkout;
      order: typeof order;
      cabinet: typeof cabinet;
      courier: typeof courier;
      admin: typeof admin;
    };
  }
}
