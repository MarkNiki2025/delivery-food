import type { MenuCategory } from '@/entities/restaurant/restaurant.types';
import { sectionId } from '../hooks/useActiveCategory';
import { MenuItemRow } from './MenuItemRow';

export function MenuSection({ category }: { category: MenuCategory }) {
  return (
    <section id={sectionId(category.id)} aria-labelledby={`${sectionId(category.id)}-title`} className="scroll-mt-16">
      <h2 id={`${sectionId(category.id)}-title`} className="mb-3 text-xl font-bold">
        {category.name}
      </h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {category.items.map((item) => (
          <li key={item.id} className="flex [&>article]:flex-1">
            <MenuItemRow item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}
