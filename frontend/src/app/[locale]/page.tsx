import type { Locale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { DevSessionPanel } from '@/features/auth/components/DevSessionPanel';

const SAMPLE_COUNTS = [1, 2, 5];

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations('common');

  return (
    <main className="p-8">
      <p>{SAMPLE_COUNTS.map((count) => t('dishes', { count })).join(', ')}</p>
      <DevSessionPanel />
    </main>
  );
}
