'use client';

import { TicketPercentIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PromoErrorCode } from '@/entities/order/order.types';

type PromoCodeFieldProps = {
  appliedCode: string | null;
  error: PromoErrorCode | 'OTHER' | null;
  applying: boolean;
  onApply: (code: string) => void;
  onRemove: () => void;
};

export function PromoCodeField({ appliedCode, error, applying, onApply, onRemove }: PromoCodeFieldProps) {
  const t = useTranslations('checkout');
  const tErrors = useTranslations('errors');
  const [text, setText] = useState('');
  const code = text.trim();

  const apply = () => {
    if (code) onApply(code);
  };

  if (appliedCode) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-600/10 px-3 py-2 text-sm">
        <span className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400">
          <TicketPercentIcon className="size-4" aria-hidden />
          {t('promoApplied', { code: appliedCode })}
        </span>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={t('promoRemove', { code: appliedCode })} onClick={onRemove}>
          <XIcon aria-hidden />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="promo-code">{t('promoLabel')}</Label>
      <div className="flex gap-2">
        <Input
          id="promo-code"
          value={text}
          maxLength={32}
          autoComplete="off"
          autoCapitalize="characters"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'promo-error' : undefined}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              apply();
            }
          }}
          className="uppercase placeholder:normal-case"
          placeholder={t('promoPlaceholder')}
        />
        <Button type="button" variant="outline" disabled={!code || applying} onClick={apply}>
          {t('promoApply')}
        </Button>
      </div>
      {error && (
        <p id="promo-error" role="alert" className="text-sm text-destructive">
          {tErrors(error === 'OTHER' ? 'INTERNAL' : error)}
        </p>
      )}
    </div>
  );
}
