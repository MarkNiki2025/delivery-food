'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { Point } from '@/entities/courier/courier.types';

type CourierHeaderProps = {
  isOnline: boolean;
  mockPosition: Point | null;
  onOpenMock: () => void;
};

export function CourierHeader({ isOnline, mockPosition, onOpenMock }: CourierHeaderProps) {
  const t = useTranslations('courier');

  return (
    <>
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <div className="flex items-center gap-2">
          {process.env.NODE_ENV === 'development' && (
            <Button variant="outline" size="sm" onClick={onOpenMock}>
              {t('mock.open')}
            </Button>
          )}
          <span className="rounded-full border px-3 py-1 text-sm">
            {isOnline ? t('shift.online') : t('shift.offline')}
          </span>
        </div>
      </header>

      {process.env.NODE_ENV === 'development' && mockPosition && (
        <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
          {t('mock.active', { lat: mockPosition.lat, lng: mockPosition.lng })} — Alt+Shift+L / Ctrl+Alt+M
        </p>
      )}
    </>
  );
}
