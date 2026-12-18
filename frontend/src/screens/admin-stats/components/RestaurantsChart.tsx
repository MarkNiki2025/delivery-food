'use client';

import { useTranslations } from 'next-intl';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AdminStatsView } from '@/entities/admin-stats/admin-stats.types';
import { useHryvnias } from '@/features/currency/hooks/useMoney';

type RestaurantsChartProps = {
  byRestaurant: AdminStatsView['byRestaurant'];
};

function ChartTooltip({
  active,
  payload,
  money,
}: {
  active?: boolean;
  payload?: { payload: { name: string; revenue: number; orders: number } }[];
  money: (kopecks: number) => string;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-xl border bg-card px-3 py-2 text-sm shadow-sm">
      <p className="font-medium">{row.name}</p>
      <p>{money(row.revenue)}</p>
    </div>
  );
}

export function RestaurantsChart({ byRestaurant }: RestaurantsChartProps) {
  const t = useTranslations('admin.stats');
  const money = useHryvnias();

  if (byRestaurant.length === 0) {
    return (
      <section aria-label={t('restaurantsTitle')} className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
        <h2 className="text-lg font-bold">{t('restaurantsTitle')}</h2>
        <p className="text-muted-foreground">{t('empty')}</p>
      </section>
    );
  }

  return (
    <section aria-label={t('restaurantsTitle')} className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
      <h2 className="text-lg font-bold">{t('restaurantsTitle')}</h2>
      <div className="w-full" style={{ height: Math.max(byRestaurant.length * 36, 120) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={byRestaurant} layout="vertical" margin={{ top: 0, right: 48, left: 0, bottom: 0 }}>
            <CartesianGrid horizontal={false} stroke="var(--border)" />
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="name"
              width={120}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: 'var(--foreground)' }}
            />
            <Tooltip content={<ChartTooltip money={money} />} cursor={{ fill: 'var(--muted)' }} />
            <Bar dataKey="revenue" fill="var(--primary)" radius={[0, 4, 4, 0]} maxBarSize={20}>
              <LabelList
                dataKey="revenue"
                position="right"
                formatter={(value) => (typeof value === 'number' ? money(value) : '')}
                style={{ fill: 'var(--foreground)', fontSize: 12 }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
