import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import type { OrderStatus } from '@/entities/order/order.types';
import { cn } from '@/shared/lib/utils';

const TONE: Record<OrderStatus, string> = {
  CREATED: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  PAID: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  ACCEPTED: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  PREPARING: 'bg-primary/15 text-primary',
  READY: 'bg-primary/15 text-primary',
  PICKED_UP: 'bg-primary/15 text-primary',
  DELIVERED: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  CANCELLED: 'bg-destructive/10 text-destructive',
  REJECTED: 'bg-destructive/10 text-destructive',
};

export function OrderStatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  const t = useTranslations('order.status');
  return <Badge className={cn(TONE[status], className)}>{t(status)}</Badge>;
}
