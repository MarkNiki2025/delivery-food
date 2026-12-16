'use client';

import { MapPinIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useDeliveryAddressStore } from '../model/delivery-address.store';

export function DeliveryAddressLabel() {
  const t = useTranslations('common');
  const label = useDeliveryAddressStore((state) => state.address.label);

  return (
    <p className="hidden items-center gap-1 text-sm text-muted-foreground sm:flex">
      <MapPinIcon className="size-4 text-primary" aria-hidden />
      <span className="sr-only">{t('deliveryAddress')}: </span>
      {label}
    </p>
  );
}
