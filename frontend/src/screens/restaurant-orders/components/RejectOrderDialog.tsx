'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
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
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { REJECT_REASONS, type RejectReason } from '@/entities/cabinet-order/cabinet-order.api';

const COMMENT_MAX = 300;

type RejectOrderDialogProps = {
  number: number;
  open: boolean;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (values: { reason: RejectReason; comment?: string }) => void;
};

export function RejectOrderDialog({ number, open, pending, onOpenChange, onConfirm }: RejectOrderDialogProps) {
  const t = useTranslations('cabinet');

  const schema = useMemo(
    () =>
      z
        .object({
          reason: z.enum(REJECT_REASONS),
          comment: z
            .string()
            .trim()
            .max(COMMENT_MAX, t('reject.commentTooLong', { max: COMMENT_MAX })),
        })
        .refine((values) => values.reason !== 'OTHER' || values.comment.length > 0, {
          path: ['comment'],
          message: t('reject.commentRequired'),
        }),
    [t],
  );

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { reason: 'OUT_OF_STOCK', comment: '' },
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
            <DialogTitle>{t('reject.title', { number })}</DialogTitle>
            <DialogDescription>{t('reject.description')}</DialogDescription>
          </DialogHeader>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">{t('reject.reasonLabel')}</legend>
            <Controller
              control={control}
              name="reason"
              render={({ field }) => (
                <RadioGroup value={field.value} onValueChange={(value) => field.onChange(value as RejectReason)}>
                  {REJECT_REASONS.map((reason) => (
                    <Label key={reason} className="flex items-center gap-2 font-normal">
                      <RadioGroupItem value={reason} />
                      {t(`reasons.${reason}`)}
                    </Label>
                  ))}
                </RadioGroup>
              )}
            />
          </fieldset>

          <div className="flex flex-col gap-2">
            <Label htmlFor="reject-comment">{t('reject.commentLabel')}</Label>
            <Textarea
              id="reject-comment"
              maxLength={COMMENT_MAX}
              aria-invalid={Boolean(errors.comment)}
              aria-describedby={errors.comment ? 'reject-comment-error' : undefined}
              {...register('comment')}
            />
            {errors.comment && (
              <p id="reject-comment-error" className="text-sm text-destructive">
                {errors.comment.message}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
              {t('reject.keep')}
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? t('reject.rejecting') : t('reject.confirm')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
