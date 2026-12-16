'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

export function LocaleSwitcher() {
  const t = useTranslations('common');
  const current = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  return (
    <div role="group" aria-label={t('language')} className="flex items-center gap-0.5">
      {routing.locales.map((locale) => (
        <Button
          key={locale}
          size="sm"
          variant={locale === current ? 'secondary' : 'ghost'}
          aria-pressed={locale === current}
          aria-label={t(`languageNames.${locale}`)}
          disabled={isPending}
          onClick={() => startTransition(() => router.replace(pathname, { locale }))}
        >
          {locale.toUpperCase()}
        </Button>
      ))}
    </div>
  );
}
