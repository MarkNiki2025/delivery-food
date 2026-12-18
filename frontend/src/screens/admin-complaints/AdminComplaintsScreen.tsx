'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { buttonVariants, Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { adminComplaintsListQuery } from '@/entities/admin-complaint/admin-complaint.queries';
import type { AdminComplaintRow } from '@/entities/admin-complaint/admin-complaint.types';
import { cn } from '@/shared/lib/utils';
import { ComplaintCard } from './components/ComplaintCard';
import { ResolveComplaintDialog } from './components/ResolveComplaintDialog';
import { useAdminComplaintsTab } from './hooks/useAdminComplaintsTab';
import { useResolveComplaint } from './hooks/useResolveComplaint';

function byNewest(a: AdminComplaintRow, b: AdminComplaintRow) {
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

export function AdminComplaintsScreen() {
  const t = useTranslations('admin.complaints');
  const { tab, setTab } = useAdminComplaintsTab();
  const [resolving, setResolving] = useState<AdminComplaintRow | null>(null);

  const open = useInfiniteQuery({ ...adminComplaintsListQuery('OPEN'), enabled: tab === 'OPEN' });
  const resolved = useInfiniteQuery({ ...adminComplaintsListQuery('RESOLVED'), enabled: tab === 'DONE' });
  const rejected = useInfiniteQuery({ ...adminComplaintsListQuery('REJECTED'), enabled: tab === 'DONE' });

  const resolve = useResolveComplaint(() => setResolving(null));

  const openItems = open.data?.pages.flatMap((page) => page.items) ?? [];
  const doneItems = [
    ...(resolved.data?.pages.flatMap((page) => page.items) ?? []),
    ...(rejected.data?.pages.flatMap((page) => page.items) ?? []),
  ].sort(byNewest);

  const items = tab === 'OPEN' ? openItems : doneItems;
  const pending = tab === 'OPEN' ? open.isPending : resolved.isPending || rejected.isPending;
  const failed = tab === 'OPEN' ? open.isError : resolved.isError || rejected.isError;
  const hasNextPage = tab === 'OPEN' ? open.hasNextPage : resolved.hasNextPage || rejected.hasNextPage;
  const fetchingNext = tab === 'OPEN' ? open.isFetchingNextPage : resolved.isFetchingNextPage || rejected.isFetchingNextPage;

  const loadMore = () => {
    if (tab === 'OPEN') {
      void open.fetchNextPage();
      return;
    }
    if (resolved.hasNextPage) void resolved.fetchNextPage();
    if (rejected.hasNextPage) void rejected.fetchNextPage();
  };

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('title')}</h1>

      <div role="tablist" className="flex gap-2">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'OPEN'}
          onClick={() => setTab('OPEN')}
          className={cn(buttonVariants({ variant: tab === 'OPEN' ? 'default' : 'outline', size: 'sm' }), 'rounded-full')}
        >
          {t('tabs.open')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'DONE'}
          onClick={() => setTab('DONE')}
          className={cn(buttonVariants({ variant: tab === 'DONE' ? 'default' : 'outline', size: 'sm' }), 'rounded-full')}
        >
          {t('tabs.done')}
        </button>
      </div>

      {pending && (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-32 rounded-2xl" />
          ))}
        </div>
      )}

      {failed && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-10 text-center">
          <p className="font-medium">{t('loadError')}</p>
        </div>
      )}

      {!pending && !failed && items.length === 0 && (
        <p className="rounded-2xl border bg-card p-8 text-center text-muted-foreground">{t('empty')}</p>
      )}

      {!pending && !failed && items.length > 0 && (
        <>
          <ul className="flex flex-col gap-3">
            {items.map((complaint) => (
              <ComplaintCard
                key={complaint.id}
                complaint={complaint}
                onResolve={tab === 'OPEN' ? setResolving : undefined}
              />
            ))}
          </ul>
          {hasNextPage && (
            <Button variant="outline" size="lg" className="self-center" disabled={fetchingNext} onClick={loadMore}>
              {t('loadMore')}
            </Button>
          )}
        </>
      )}

      <ResolveComplaintDialog
        complaint={resolving}
        pending={resolve.isPending}
        onOpenChange={(next) => !next && setResolving(null)}
        onConfirm={(values) => resolving && resolve.mutate({ id: resolving.id, ...values })}
      />
    </main>
  );
}
