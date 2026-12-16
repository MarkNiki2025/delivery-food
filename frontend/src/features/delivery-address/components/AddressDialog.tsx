'use client';

import { useQuery } from '@tanstack/react-query';
import { LoaderCircleIcon, MapPinIcon, SearchIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toApiError } from '@/shared/api/api-error';
import { useDebouncedValue } from '@/shared/lib/useDebouncedValue';
import { addressSearchQuery, MIN_QUERY_LENGTH } from '../delivery-address.api';
import { useDeliveryAddressStore } from '../model/delivery-address.store';

const SEARCH_DEBOUNCE_MS = 300;

type AddressDialogProps = { open: boolean; onOpenChange: (open: boolean) => void };

export function AddressDialog({ open, onOpenChange }: AddressDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        {open && <AddressSearch onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function AddressSearch({ onDone }: { onDone: () => void }) {
  const t = useTranslations('common.address');
  const tErrors = useTranslations('errors');
  const current = useDeliveryAddressStore((state) => state.address);
  const setAddress = useDeliveryAddressStore((state) => state.setAddress);
  const [text, setText] = useState('');
  const q = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS);
  const search = useQuery(addressSearchQuery(q, { lat: current.lat, lng: current.lng }));
  const tooShort = q.length < MIN_QUERY_LENGTH;

  return (
    <>
      <DialogHeader className="flex-row items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <DialogTitle className="text-lg font-bold">{t('title')}</DialogTitle>
          <DialogDescription>{t('current', { label: current.label })}</DialogDescription>
        </div>
        <DialogClose render={<Button variant="ghost" size="icon-sm" />}>
          <XIcon aria-hidden />
          <span className="sr-only">{t('close')}</span>
        </DialogClose>
      </DialogHeader>

      <div className="relative">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          autoFocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={100}
          placeholder={t('placeholder')}
          aria-label={t('searchLabel')}
          className="h-10 pl-9"
        />
        {search.isFetching && (
          <LoaderCircleIcon
            className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
            aria-hidden
          />
        )}
      </div>

      <div aria-live="polite" className="min-h-24">
        {tooShort && <p className="text-sm text-muted-foreground">{t('hint', { min: MIN_QUERY_LENGTH })}</p>}
        {!tooShort && search.isError && (
          <p role="alert" className="text-sm text-destructive">
            {tErrors(toApiError(search.error).code)}
          </p>
        )}
        {!tooShort && search.isSuccess && search.data.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('nothingFound')}</p>
        )}
        {!tooShort && search.isSuccess && search.data.length > 0 && (
          <ul aria-label={t('results')} className="flex flex-col gap-1">
            {search.data.map((result) => (
              <li key={`${result.lat},${result.lng},${result.label}`}>
                <button
                  type="button"
                  onClick={() => {
                    setAddress(result);
                    onDone();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <MapPinIcon className="size-4 shrink-0 text-primary" aria-hidden />
                  {result.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
