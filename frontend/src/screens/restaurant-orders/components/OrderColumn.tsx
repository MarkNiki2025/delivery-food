import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';

type OrderColumnProps = {
  id: string;
  title: string;
  count: number;
  emptyText: string;
  hiddenOnMobile: boolean;
  children: ReactNode;
};

export function OrderColumn({ id, title, count, emptyText, hiddenOnMobile, children }: OrderColumnProps) {
  return (
    <section
      aria-labelledby={id}
      className={cn('flex-col gap-4 rounded-3xl bg-accent p-4 md:flex', hiddenOnMobile ? 'hidden' : 'flex')}
    >
      <h2 id={id} className="px-1 text-lg font-semibold">
        {title} ({count})
      </h2>
      {count === 0 ? <p className="px-1 pb-2 text-sm text-muted-foreground">{emptyText}</p> : children}
    </section>
  );
}
