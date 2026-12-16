'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeftIcon } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { restaurantQuery } from '@/entities/restaurant/restaurant.queries';
import type { MenuItem } from '@/entities/restaurant/restaurant.types';
import type { CartLineDraft } from '@/features/cart/cart.types';
import { ReplaceCartDialog } from '@/features/cart/components/ReplaceCartDialog';
import { useAddToCart } from '@/features/cart/hooks/useAddToCart';
import { useDeliveryAddressStore } from '@/features/delivery-address/model/delivery-address.store';
import { Link } from '@/i18n/navigation';
import { toApiError } from '@/shared/api/api-error';
import { CategoryTabs } from './components/CategoryTabs';
import { MenuItemDialog } from './components/MenuItemDialog';
import { MenuSection } from './components/MenuSection';
import { RestaurantHero } from './components/RestaurantHero';
import { useActiveCategory } from './hooks/useActiveCategory';
import { useItemDialog } from './hooks/useItemDialog';

export function RestaurantScreen() {
  const t = useTranslations('restaurant');
  const { slug } = useParams<{ slug: string }>();
  const lat = useDeliveryAddressStore((state) => state.address.lat);
  const lng = useDeliveryAddressStore((state) => state.address.lng);
  const query = useQuery(restaurantQuery(slug, { lat, lng }));
  const categories = query.data?.categories.filter((category) => category.items.length > 0) ?? [];
  const [activeId, selectCategory] = useActiveCategory(categories.map((category) => category.id));
  const itemDialog = useItemDialog();
  const cart = useAddToCart();
  const restaurant = query.data;
  const canOrder = restaurant ? restaurant.isOpen && restaurant.isAcceptingOrders : false;
  const dialogItem =
    categories.flatMap((category) => category.items).find((item) => item.id === itemDialog.itemId && item.isAvailable) ??
    null;

  const addDraft = (draft: CartLineDraft) => {
    if (!restaurant) return;
    cart.add({ id: restaurant.id, slug: restaurant.slug, name: restaurant.name }, draft);
  };

  const handleAdd = (item: MenuItem) => {
    if (item.optionGroups.length > 0) {
      itemDialog.open(item.id);
      return;
    }
    addDraft({ menuItemId: item.id, name: item.name, unitPrice: item.price, options: [], quantity: 1 });
  };

  const addFromDialog = (draft: CartLineDraft) => {
    itemDialog.close();
    addDraft(draft);
  };

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
      <Link href="/restaurants" className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'w-fit' })}>
        <ArrowLeftIcon aria-hidden />
        {t('backToCatalog')}
      </Link>

      {query.isPending && (
        <div aria-busy="true" className="flex flex-col gap-4">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-8 w-80 rounded-full" />
          <div className="grid gap-3 md:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-24 rounded-2xl" />
            ))}
          </div>
        </div>
      )}

      {query.isError && toApiError(query.error).status === 404 && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-10 text-center">
          <h1 className="text-xl font-bold">{t('notFound')}</h1>
          <p className="text-sm text-muted-foreground">{t('notFoundHint')}</p>
        </div>
      )}

      {query.isError && toApiError(query.error).status !== 404 && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-10 text-center">
          <p className="font-medium">{t('loadError')}</p>
          <Button variant="outline" onClick={() => query.refetch()}>
            {t('retry')}
          </Button>
        </div>
      )}

      {query.isSuccess && (
        <>
          <RestaurantHero restaurant={query.data} />
          {categories.length === 0 ? (
            <p className="rounded-2xl border bg-card p-10 text-center text-muted-foreground">{t('emptyMenu')}</p>
          ) : (
            <>
              <CategoryTabs categories={categories} activeId={activeId} onSelect={selectCategory} />
              <div className="flex flex-col gap-8">
                {categories.map((category) => (
                  <MenuSection key={category.id} category={category} onAdd={canOrder ? handleAdd : undefined} />
                ))}
              </div>
            </>
          )}
        </>
      )}
      <MenuItemDialog item={canOrder ? dialogItem : null} onClose={itemDialog.close} onAdd={addFromDialog} />
      <ReplaceCartDialog
        currentRestaurant={cart.replaceFrom}
        onConfirm={cart.confirmReplace}
        onCancel={cart.cancelReplace}
      />
    </main>
  );
}
