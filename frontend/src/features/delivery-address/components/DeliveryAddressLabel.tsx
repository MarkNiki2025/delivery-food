'use client';

import { ChevronDownIcon, MapPinIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useDeliveryAddressStore } from '../model/delivery-address.store';
import { AddressDialog } from './AddressDialog';

export function DeliveryAddressLabel() {
  const t = useTranslations('common');
  const label = useDeliveryAddressStore((state) => state.address.label);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    void useDeliveryAddressStore.persist.rehydrate();
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden max-w-64 items-center gap-1 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 sm:flex"
      >
        <MapPinIcon className="size-4 shrink-0 text-primary" aria-hidden />
        <span className="sr-only">{t('deliveryAddress')}: </span>
        <span className="truncate">{label}</span>
        <ChevronDownIcon className="size-4 shrink-0" aria-hidden />
      </button>
      <AddressDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
