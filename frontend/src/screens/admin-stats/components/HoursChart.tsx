'use client';

import { useTranslations } from 'next-intl';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AdminStatsView } from '@/entities/admin-stats/admin-stats.types';

type HoursChartProps = {
  byHour: AdminStatsView['byHour'];
};

const TICK_STEP = 3;

function ChartTooltip({
  active,
  payload,
  label,
  t,
}: {
  active?: boolean;
  payload?: { value: number }[];
  label?: number;
  t: ReturnType<typeof useTranslations<'admin.stats'>>;
}) {
  if (!active || !payload?.length || label === undefined) return null;
  return (
    <div className="rounded-xl border bg-card px-3 py-2 text-sm shadow-sm">
      <p className="text-muted-foreground">{t('hourLabel', { hour: label })}</p>
      <p className="font-medium">{t('ordersCount', { count: payload[0].value })}</p>
    </div>
  );
}

export function HoursChart({ byHour }: HoursChartProps) {
  const t = useTranslations('admin.stats');

  return (
    <section aria-label={t('hoursTitle')} className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
      <h2 className="text-lg font-bold">{t('hoursTitle')}</h2>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={byHour} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="hour"
              tickFormatter={(hour: number) => (hour % TICK_STEP === 0 ? String(hour) : '')}
              interval={0}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
            />
            <YAxis tickLine={false} axisLine={false} width={32} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} />
            <Tooltip content={<ChartTooltip t={t} />} cursor={{ fill: 'var(--muted)' }} />
            <Bar dataKey="orders" fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={16} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
