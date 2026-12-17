'use client';

import { useTranslations } from 'next-intl';
import { useSecondsLeft } from '@/shared/lib/useSecondsLeft';
import { cn } from '@/shared/lib/utils';

const URGENT_SECONDS = 60;

export function AcceptCountdown({ deadline }: { deadline: string | null }) {
  const t = useTranslations('cabinet.card');
  const seconds = useSecondsLeft(deadline);
  if (seconds <= 0) return null;
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <p
      className={cn(
        'text-sm font-medium tabular-nums',
        seconds <= URGENT_SECONDS ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      {t('acceptWithin', { time })}
    </p>
  );
}
