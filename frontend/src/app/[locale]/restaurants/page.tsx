import { Suspense } from 'react';
import { Header } from '@/components/Header';
import { RestaurantsScreen } from '@/screens/restaurants/RestaurantsScreen';

export default function Page() {
  return (
    <>
      <Header />
      <Suspense>
        <RestaurantsScreen />
      </Suspense>
    </>
  );
}
