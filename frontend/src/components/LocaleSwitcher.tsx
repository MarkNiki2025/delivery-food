'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Fragment, useTransition } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { cn } from '@/shared/lib/utils';

export function LocaleSwitcher() {
  const t = useTranslations('common');
  const current = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  return (
    <div
      role="group"
      aria-label={t('language')}
      className="flex h-8 items-center rounded-full border bg-card px-1 text-sm"
    >
      {routing.locales.map((locale, index) => (
        <Fragment key={locale}>
          {index > 0 && <span aria-hidden className="h-4 w-px bg-border" />}
          <button
            type="button"
            aria-pressed={locale === current}
            disabled={isPending}
            onClick={() => startTransition(() => router.replace(pathname, { locale }))}
            className={cn(
              'rounded-full px-2.5 py-0.5 font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
              locale === current ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {locale.toUpperCase()}
          </button>
        </Fragment>
      ))}
    </div>
  );
}
