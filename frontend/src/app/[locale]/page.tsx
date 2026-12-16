import type { Locale } from 'next-intl';
import { redirect } from '@/i18n/navigation';

export const instant = false;

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  redirect({ href: '/restaurants', locale: locale as Locale });
}
