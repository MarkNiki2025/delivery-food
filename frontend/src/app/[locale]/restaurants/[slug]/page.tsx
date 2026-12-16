import { Suspense } from 'react';
import { Header } from '@/components/Header';
import { RestaurantScreen } from '@/screens/restaurant/RestaurantScreen';

export default function Page() {
  return (
    <>
      <Header />
      <Suspense>
        <RestaurantScreen />
      </Suspense>
    </>
  );
}
