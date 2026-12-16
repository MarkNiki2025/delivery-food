'use client';

import { MapPinIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDeliveryAddressStore } from '@/features/delivery-address/model/delivery-address.store';

export function AddressSection() {
  const t = useTranslations('checkout');
  const label = useDeliveryAddressStore((state) => state.address.label);

  return (
    <section aria-labelledby="address-title" className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <h2 id="address-title" className="text-lg font-bold">
        {t('addressTitle')}
      </h2>
      <p className="flex items-center gap-2 font-medium">
        <MapPinIcon className="size-4 text-primary" aria-hidden />
        {label}
      </p>
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <div className="flex flex-col gap-2">
          <Label htmlFor="apartment">{t('apartment')}</Label>
          <Input id="apartment" maxLength={20} autoComplete="address-line2" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="comment">{t('comment')}</Label>
          <Input id="comment" maxLength={300} placeholder={t('commentPlaceholder')} />
        </div>
      </div>
    </section>
  );
}
