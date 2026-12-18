'use client';

import { CheckCircle2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { toApiError } from '@/shared/api/api-error';
import { useSubmitComplaint } from '../hooks/useSubmitComplaint';
import { ComplaintDialog } from './ComplaintDialog';

export function ComplaintButton({ orderId }: { orderId: string }) {
  const t = useTranslations('order.complaint');
  const tErrors = useTranslations('errors');
  const [open, setOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const submit = useSubmitComplaint(orderId, () => {
    setSubmitted(true);
    setOpen(false);
  });
  const failure = submit.error && !submitted ? toApiError(submit.error) : null;

  if (submitted) {
    return (
      <p className="flex w-fit items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">
        <CheckCircle2Icon className="size-4 shrink-0 text-primary" aria-hidden />
        {t('submitted')}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        className="w-fit"
        onClick={() => {
          submit.reset();
          setOpen(true);
        }}
      >
        {t('button')}
      </Button>
      {failure && !open && (
        <p role="alert" className="text-sm text-destructive">
          {tErrors(failure.code)}
        </p>
      )}
      <ComplaintDialog
        open={open}
        pending={submit.isPending}
        onOpenChange={setOpen}
        onConfirm={(values) => submit.mutate(values)}
      />
    </div>
  );
}
