import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { locale as rootLocale } from 'next/root-params';
import { routing } from './routing';

export default getRequestConfig(async () => {
  const requested = await rootLocale();
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const [common, auth, errors, catalog, restaurant, cart, checkout, order, cabinet, courier, admin] = await Promise.all([
    import(`./messages/${locale}/common.json`),
    import(`./messages/${locale}/auth.json`),
    import(`./messages/${locale}/errors.json`),
    import(`./messages/${locale}/catalog.json`),
    import(`./messages/${locale}/restaurant.json`),
    import(`./messages/${locale}/cart.json`),
    import(`./messages/${locale}/checkout.json`),
    import(`./messages/${locale}/order.json`),
    import(`./messages/${locale}/cabinet.json`),
    import(`./messages/${locale}/courier.json`),
    import(`./messages/${locale}/admin.json`),
  ]);
  return {
    locale,
    messages: {
      common: common.default,
      auth: auth.default,
      errors: errors.default,
      catalog: catalog.default,
      restaurant: restaurant.default,
      cart: cart.default,
      checkout: checkout.default,
      order: order.default,
      cabinet: cabinet.default,
      courier: courier.default,
      admin: admin.default,
    },
  };
});
