'use client';

import { useTranslations } from 'next-intl';
import { buttonVariants } from '@/components/ui/button';
import type { MenuCategory } from '@/entities/restaurant/restaurant.types';
import { cn } from '@/shared/lib/utils';
import { sectionId } from '../hooks/useActiveCategory';

type CategoryTabsProps = {
  categories: MenuCategory[];
  activeId: string | null;
  onSelect: (id: string) => void;
};

export function CategoryTabs({ categories, activeId, onSelect }: CategoryTabsProps) {
  const t = useTranslations('restaurant');

  return (
    <nav aria-label={t('categories')} className="sticky top-0 z-10 -mx-4 bg-background/95 px-4 py-3 backdrop-blur">
      <div className="flex gap-2 overflow-x-auto">
        {categories.map((category) => {
          const active = category.id === activeId;
          return (
            <a
              key={category.id}
              href={`#${sectionId(category.id)}`}
              aria-current={active ? 'true' : undefined}
              onClick={(event) => {
                event.preventDefault();
                onSelect(category.id);
              }}
              className={cn(
                buttonVariants({ variant: active ? 'default' : 'outline', size: 'sm' }),
                'h-8 shrink-0 rounded-full px-3.5',
              )}
            >
              {category.name}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
