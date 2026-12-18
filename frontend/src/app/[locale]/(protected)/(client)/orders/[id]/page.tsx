import { Suspense } from 'react';
import { OrderScreen } from '@/screens/order/OrderScreen';
import { Skeleton } from '@/components/ui/skeleton';

export const instant = false;

export default function Page() {
  return (
    <Suspense
      fallback={
        <main aria-busy="true" className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-64 rounded-2xl" />
        </main>
      }
    >
      <OrderScreen />
    </Suspense>
  );
}
