import { useFormatter, useTranslations } from 'next-intl';
import type { AdminStatsView } from '@/entities/admin-stats/admin-stats.types';
import { useHryvnias } from '@/features/currency/hooks/useMoney';

type StatTilesProps = {
  totals: AdminStatsView['totals'];
};

export function StatTiles({ totals }: StatTilesProps) {
  const t = useTranslations('admin.stats.tiles');
  const money = useHryvnias();
  const format = useFormatter();

  const tiles = [
    { key: 'revenue', value: money(totals.revenue) },
    { key: 'orders', value: format.number(totals.orders) },
    { key: 'avgCheck', value: money(totals.avgCheck) },
    { key: 'refunded', value: money(totals.refunded) },
    { key: 'cancelRate', value: format.number(totals.cancelRate, { style: 'percent', maximumFractionDigits: 1 }) },
  ] as const;

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {tiles.map((tile) => (
        <div key={tile.key} className="flex flex-col gap-1 rounded-2xl border bg-card p-4">
          <span className="text-sm text-muted-foreground">{t(tile.key)}</span>
          <span className="text-2xl font-bold">{tile.value}</span>
        </div>
      ))}
    </div>
  );
}
