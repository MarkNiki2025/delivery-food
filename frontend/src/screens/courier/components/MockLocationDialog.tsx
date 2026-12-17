'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Point } from '@/entities/courier/courier.types';
import { useCourierLocationStore } from '@/features/courier-location/courier-location.store';
import { useTranslations } from 'next-intl';

type MockLocationDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const KYIV_TEST_POINT: Point = { lat: 50.4501, lng: 30.5234 };

export function MockLocationDialog({ open, onOpenChange }: MockLocationDialogProps) {
  const t = useTranslations('courier.mock');
  const position = useCourierLocationStore((state) => state.position);
  const mockPosition = useCourierLocationStore((state) => state.mockPosition);
  const setMockPosition = useCourierLocationStore((state) => state.setMockPosition);
  const [lat, setLat] = useState(String(KYIV_TEST_POINT.lat));
  const [lng, setLng] = useState(String(KYIV_TEST_POINT.lng));
  const parsedLat = Number(lat);
  const parsedLng = Number(lng);
  const valid = lat.trim() !== '' && lng.trim() !== '' && Number.isFinite(parsedLat) && Number.isFinite(parsedLng)
    && parsedLat >= -90 && parsedLat <= 90 && parsedLng >= -180 && parsedLng <= 180;

  useEffect(() => {
    if (!open) return;
    const currentState = useCourierLocationStore.getState();
    const current = currentState.mockPosition ?? KYIV_TEST_POINT;
    setLat(String(current.lat));
    setLng(String(current.lng));
  }, [open]);

  const apply = () => {
    if (!valid) return;
    setMockPosition({ lat: parsedLat, lng: parsedLng });
    onOpenChange(false);
  };

  const useDeviceLocation = () => {
    setMockPosition(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('title')}цвіа</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>
        <div className='grid grid-cols-2 gap-3'>
          <label className='flex flex-col gap-1 text-sm'>
            {t('latitude')}
            <input type='number' step='any' min={-90} max={90} value={lat} onChange={(event) => setLat(event.target.value)} className='h-9 rounded-md border bg-background px-3' />
          </label>
          <label className='flex flex-col gap-1 text-sm'>
            {t('longitude')}
            <input type='number' step='any' min={-180} max={180} value={lng} onChange={(event) => setLng(event.target.value)} className='h-9 rounded-md border bg-background px-3' />
          </label>
        </div>
        <p aria-live='polite' className='text-xs text-muted-foreground'>
          {mockPosition ? t('active', { lat: mockPosition.lat, lng: mockPosition.lng }) : t('shortcut')}
        </p>
        <DialogFooter>
          {mockPosition && <Button variant='outline' onClick={useDeviceLocation}>{t('useDevice')}</Button>}
          <Button onClick={apply} disabled={!valid}>{t('apply')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
