import { useTranslations } from 'next-intl';
import type { Messages } from 'next-intl';

type PlaceholderScreenProps = {
  titleKey: keyof Messages['common']['pages'];
  stage: number;
};

export function PlaceholderScreen({ titleKey, stage }: PlaceholderScreenProps) {
  const t = useTranslations('common');

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <section className="flex flex-col gap-2 rounded-2xl border bg-card p-6">
        <h1 className="text-2xl font-semibold">{t(`pages.${titleKey}`)}</h1>
        <p className="text-muted-foreground">{t('comingSoon', { stage })}</p>
      </section>
    </main>
  );
}
