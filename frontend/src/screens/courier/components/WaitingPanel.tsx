import { useTranslations } from 'next-intl';

export function WaitingPanel() {
  const t = useTranslations('courier.waiting');
  return (
    <section className="flex flex-col gap-2 rounded-2xl border bg-card p-5">
      <h2 className="font-bold">{t('title')}</h2>
      <p className="text-sm text-muted-foreground">{t('hint')}</p>
    </section>
  );
}
