'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const REASON_MAX = 100;
const COMMENT_MAX = 300;

type CancelOrderDialogProps = {
  number: number;
  open: boolean;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (values: { reason: string; comment?: string }) => void;
};

export function CancelOrderDialog({ number, open, pending, onOpenChange, onConfirm }: CancelOrderDialogProps) {
  const t = useTranslations('admin.orderDetails.cancel');

  const schema = useMemo(
    () =>
      z.object({
        reason: z.string().trim().min(1).max(REASON_MAX),
        comment: z.string().trim().max(COMMENT_MAX),
      }),
    [],
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { reason: '', comment: '' },
  });

  const submit = handleSubmit(({ reason, comment }) => onConfirm({ reason, ...(comment && { comment }) }));

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent showCloseButton={false}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t('title', { number })}</DialogTitle>
            <DialogDescription>{t('description')}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Label htmlFor="cancel-reason">{t('reasonLabel')}</Label>
            <Input
              id="cancel-reason"
              maxLength={REASON_MAX}
              placeholder={t('reasonPlaceholder')}
              aria-invalid={Boolean(errors.reason)}
              {...register('reason')}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="cancel-comment">{t('commentLabel')}</Label>
            <Textarea id="cancel-comment" maxLength={COMMENT_MAX} {...register('comment')} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
              {t('keep')}
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? t('cancelling') : t('confirm')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
