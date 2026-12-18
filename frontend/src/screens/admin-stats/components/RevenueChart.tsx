'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AdminStatsView } from '@/entities/admin-stats/admin-stats.types';
import { useHryvnias } from '@/features/currency/hooks/useMoney';

type RevenueChartProps = {
  daily: AdminStatsView['daily'];
};

function ChartTooltip({
  active,
  payload,
  label,
  formatDate,
  money,
}: {
  active?: boolean;
  payload?: { value: number }[];
  label?: string;
  formatDate: (date: string) => string;
  money: (kopecks: number) => string;
}) {
  if (!active || !payload?.length || !label) return null;
  return (
    <div className="rounded-xl border bg-card px-3 py-2 text-sm shadow-sm">
      <p className="text-muted-foreground">{formatDate(label)}</p>
      <p className="font-medium">{money(payload[0].value)}</p>
    </div>
  );
}

export function RevenueChart({ daily }: RevenueChartProps) {
  const t = useTranslations('admin.stats');
  const format = useFormatter();
  const money = useHryvnias();
  const formatDate = (date: string) => format.dateTime(new Date(date), { day: 'numeric', month: 'short' });
  const tickInterval = daily.length > 30 ? 6 : daily.length > 14 ? 2 : 0;

  return (
    <section aria-label={t('revenueTitle')} className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
      <h2 className="text-lg font-bold">{t('revenueTitle')}</h2>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={daily} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.12} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="date"
              tickFormatter={formatDate}
              interval={tickInterval}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
            />
            <YAxis
              tickFormatter={(value: number) => format.number(value / 100)}
              tickLine={false}
              axisLine={false}
              width={48}
              tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
            />
            <Tooltip content={<ChartTooltip formatDate={formatDate} money={money} />} />
            <Area
              type="monotone"
              dataKey="revenue"
              stroke="var(--primary)"
              strokeWidth={2}
              fill="url(#revenueFill)"
              activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
