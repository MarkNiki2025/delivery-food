'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { buttonVariants, Button } from '@/components/ui/button';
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
import type { AdminComplaintRow } from '@/entities/admin-complaint/admin-complaint.types';
import { cn } from '@/shared/lib/utils';

const RESOLUTION_MAX = 1000;
const KOPECKS_IN_HRYVNIA = 100;
const STATUS_OPTIONS = ['RESOLVED', 'REJECTED'] as const;

const schema = z.object({
  status: z.enum(['RESOLVED', 'REJECTED']),
  resolution: z.string().trim().min(1).max(RESOLUTION_MAX),
  refundAmount: z.string().trim(),
});

type ResolveComplaintDialogProps = {
  complaint: AdminComplaintRow | null;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (values: { status: 'RESOLVED' | 'REJECTED'; resolution: string; refundAmount?: number }) => void;
};

export function ResolveComplaintDialog({ complaint, pending, onOpenChange, onConfirm }: ResolveComplaintDialogProps) {
  const t = useTranslations('admin.complaints.resolveDialog');

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { status: 'RESOLVED', resolution: '', refundAmount: '' },
  });

  const submit = handleSubmit(({ status, resolution, refundAmount }) => {
    const hryvnias = Number(refundAmount.replace(',', '.'));
    onConfirm({
      status,
      resolution,
      ...(refundAmount && Number.isFinite(hryvnias) && hryvnias > 0
        ? { refundAmount: Math.round(hryvnias * KOPECKS_IN_HRYVNIA) }
        : {}),
    });
  });

  return (
    <Dialog
      open={complaint !== null}
      onOpenChange={(next) => {
        if (pending) return;
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent showCloseButton={false}>
        {complaint && (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>{t('title', { number: complaint.order.number })}</DialogTitle>
              <DialogDescription>{complaint.text}</DialogDescription>
            </DialogHeader>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">{t('statusLabel')}</legend>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <div role="group" className="flex gap-2">
                    {STATUS_OPTIONS.map((status) => (
                      <button
                        key={status}
                        type="button"
                        aria-pressed={field.value === status}
                        onClick={() => field.onChange(status)}
                        className={cn(
                          buttonVariants({ variant: field.value === status ? 'default' : 'outline', size: 'sm' }),
                        )}
                      >
                        {t(`statuses.${status}`)}
                      </button>
                    ))}
                  </div>
                )}
              />
            </fieldset>

            <div className="flex flex-col gap-2">
              <Label htmlFor="resolve-resolution">{t('resolutionLabel')}</Label>
              <Textarea
                id="resolve-resolution"
                maxLength={RESOLUTION_MAX}
                aria-invalid={Boolean(errors.resolution)}
                {...register('resolution')}
              />
              {errors.resolution && <p className="text-sm text-destructive">{t('resolutionRequired')}</p>}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="resolve-refund">{t('refundLabel')}</Label>
              <Input
                id="resolve-refund"
                inputMode="decimal"
                placeholder="0"
                {...register('refundAmount')}
              />
              <p className="text-xs text-muted-foreground">{t('refundHint')}</p>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? t('saving') : t('confirm')}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
