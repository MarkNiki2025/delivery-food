import { Header } from '@/components/Header';
import { PlaceholderScreen } from '@/screens/placeholder/PlaceholderScreen';

export default function Page() {
  return (
    <>
      <Header />
      <PlaceholderScreen titleKey="restaurants" stage={2} />
    </>
  );
}
