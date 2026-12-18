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
import { COMPLAINT_REASONS, type ComplaintReason } from '@/entities/complaint/complaint.types';

const TEXT_MAX = 1000;

type ComplaintDialogProps = {
  open: boolean;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (values: { reason: ComplaintReason; text: string }) => void;
};

export function ComplaintDialog({ open, pending, onOpenChange, onConfirm }: ComplaintDialogProps) {
  const t = useTranslations('order.complaint');

  const schema = useMemo(
    () =>
      z.object({
        reason: z.enum(COMPLAINT_REASONS),
        text: z
          .string()
          .trim()
          .min(1, t('textRequired'))
          .max(TEXT_MAX, t('textTooLong', { max: TEXT_MAX })),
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
    defaultValues: { reason: 'LATE', text: '' },
  });

  const submit = handleSubmit(onConfirm);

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
            <DialogTitle>{t('title')}</DialogTitle>
            <DialogDescription>{t('description')}</DialogDescription>
          </DialogHeader>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">{t('reasonLabel')}</legend>
            <Controller
              control={control}
              name="reason"
              render={({ field }) => (
                <RadioGroup value={field.value} onValueChange={(value) => field.onChange(value as ComplaintReason)}>
                  {COMPLAINT_REASONS.map((reason) => (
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
            <Label htmlFor="complaint-text">{t('textLabel')}</Label>
            <Textarea
              id="complaint-text"
              maxLength={TEXT_MAX}
              aria-invalid={Boolean(errors.text)}
              aria-describedby={errors.text ? 'complaint-text-error' : undefined}
              {...register('text')}
            />
            {errors.text && (
              <p id="complaint-text-error" className="text-sm text-destructive">
                {errors.text.message}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? t('sending') : t('confirm')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
