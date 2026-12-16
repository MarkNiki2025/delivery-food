'use client';

import { MapPinIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AddressDialog } from '@/features/delivery-address/components/AddressDialog';
import { useDeliveryAddressStore } from '@/features/delivery-address/model/delivery-address.store';
import type { CheckoutFormValues } from '../checkout.types';

type AddressSectionProps = {
  register: UseFormRegister<CheckoutFormValues>;
  errors: FieldErrors<CheckoutFormValues>;
};

export function AddressSection({ register, errors }: AddressSectionProps) {
  const t = useTranslations('checkout');
  const tAddress = useTranslations('common.address');
  const label = useDeliveryAddressStore((state) => state.address.label);
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <section aria-labelledby="address-title" className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <h2 id="address-title" className="text-lg font-bold">
        {t('addressTitle')}
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-medium">
          <MapPinIcon className="size-4 shrink-0 text-primary" aria-hidden />
          {label}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => setDialogOpen(true)}>
          {tAddress('change')}
        </Button>
      </div>
      <AddressDialog open={dialogOpen} onOpenChange={setDialogOpen} />
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <div className="flex flex-col gap-2">
          <Label htmlFor="apartment">{t('apartment')}</Label>
          <Input
            id="apartment"
            autoComplete="address-line2"
            aria-invalid={errors.apartment ? true : undefined}
            aria-describedby={errors.apartment ? 'apartment-error' : undefined}
            {...register('apartment')}
          />
          {errors.apartment && (
            <p id="apartment-error" className="text-sm text-destructive">
              {errors.apartment.message}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="comment">{t('comment')}</Label>
          <Input
            id="comment"
            placeholder={t('commentPlaceholder')}
            aria-invalid={errors.comment ? true : undefined}
            aria-describedby={errors.comment ? 'comment-error' : undefined}
            {...register('comment')}
          />
          {errors.comment && (
            <p id="comment-error" className="text-sm text-destructive">
              {errors.comment.message}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
