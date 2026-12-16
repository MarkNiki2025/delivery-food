'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { CartRestaurant } from '../cart.types';

type ReplaceCartDialogProps = {
  currentRestaurant: CartRestaurant | null;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ReplaceCartDialog({ currentRestaurant, onConfirm, onCancel }: ReplaceCartDialogProps) {
  const t = useTranslations('cart');

  return (
    <Dialog open={currentRestaurant !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t('replaceTitle')}</DialogTitle>
          <DialogDescription>{t('replaceDescription', { name: currentRestaurant?.name ?? '' })}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {t('replaceCancel')}
          </Button>
          <Button onClick={onConfirm}>{t('replaceConfirm')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
