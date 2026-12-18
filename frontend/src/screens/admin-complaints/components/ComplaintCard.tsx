import { useFormatter, useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { AdminComplaintRow } from '@/entities/admin-complaint/admin-complaint.types';
import { Link } from '@/i18n/navigation';

type ComplaintCardProps = {
  complaint: AdminComplaintRow;
  onResolve?: (complaint: AdminComplaintRow) => void;
};

export function ComplaintCard({ complaint, onResolve }: ComplaintCardProps) {
  const t = useTranslations('admin.complaints');
  const format = useFormatter();

  return (
    <li className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/admin/orders/${complaint.order.id}`} className="font-medium text-primary hover:underline">
          №{complaint.order.number}
        </Link>
        <Badge variant={complaint.status === 'REJECTED' ? 'outline' : complaint.status === 'OPEN' ? 'destructive' : 'secondary'}>
          {t(`statuses.${complaint.status}`)}
        </Badge>
      </div>
      <p className="text-sm text-muted-foreground">
        {complaint.client.name} · {complaint.client.email} ·{' '}
        {format.dateTime(new Date(complaint.createdAt), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
      </p>
      <p className="text-sm font-medium">{t(`reasons.${complaint.reason}`)}</p>
      <p className="text-sm">{complaint.text}</p>
      {complaint.resolution && (
        <p className="rounded-xl bg-muted/50 p-3 text-sm">
          <span className="font-medium">{t('resolutionLabel')}:</span> {complaint.resolution}
        </p>
      )}
      {onResolve && (
        <Button variant="outline" size="sm" className="w-fit" onClick={() => onResolve(complaint)}>
          {t('resolveAction')}
        </Button>
      )}
    </li>
  );
}
