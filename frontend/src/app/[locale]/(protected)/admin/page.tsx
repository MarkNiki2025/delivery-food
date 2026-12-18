import type { Locale } from 'next-intl';
import { redirect } from '@/i18n/navigation';

export const instant = false;

export default async function Page({ params }: PageProps<'/[locale]/admin'>) {
  const { locale } = await params;
  redirect({ href: '/admin/live', locale: locale as Locale });
}
