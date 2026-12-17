'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Order } from '@/entities/order/order.types';
import { toApiError } from '@/shared/api/api-error';
import { useHryvnias } from '@/features/currency/hooks/useMoney';
import { useCancelOrder } from '../hooks/useCancelOrder';

export function CancelOrderButton({ order }: { order: Order }) {
  const t = useTranslations('order.cancel');
  const tErrors = useTranslations('errors');
  const money = useHryvnias();
  const [open, setOpen] = useState(false);
  const cancel = useCancelOrder(order.id, () => setOpen(false));
  const failure = cancel.error ? toApiError(cancel.error) : null;

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        className="w-fit text-destructive hover:text-destructive"
        onClick={() => {
          cancel.reset();
          setOpen(true);
        }}
      >
        {t('button')}
      </Button>
      {failure && !open && (
        <p role="alert" className="text-sm text-destructive">
          {tErrors(failure.code)}
        </p>
      )}
      <Dialog open={open} onOpenChange={(next) => !cancel.isPending && setOpen(next)}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t('title', { number: order.number })}</DialogTitle>
            <DialogDescription>
              {order.status === 'PAID' ? t('paid', { amount: money(order.total) }) : t('unpaid')}
            </DialogDescription>
          </DialogHeader>
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {tErrors(failure.code)}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={cancel.isPending} onClick={() => setOpen(false)}>
              {t('keep')}
            </Button>
            <Button variant="destructive" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
              {cancel.isPending ? t('cancelling') : t('confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
