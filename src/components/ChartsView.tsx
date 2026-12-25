import {
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Category, Expense } from '@/domain/types';
import {
  formatCompactCurrency,
  formatCurrency,
  formatShortMonthLabel,
  getLastNMonthKeys,
} from '@/lib/format';
import { CategoryIcon } from './CategoryIcon';

interface ChartsViewProps {
  selectedMonthKey: string;
  monthExpenses: Expense[];
  recentExpenses: Expense[];
  categories: Category[];
}

export function ChartsView({
  selectedMonthKey,
  monthExpenses,
  recentExpenses,
  categories,
}: ChartsViewProps) {
  const monthKeys = getLastNMonthKeys(selectedMonthKey, 6);
  const totalsByMonth = new Map<string, number>();

  for (const exp of recentExpenses) {
    totalsByMonth.set(exp.monthKey, (totalsByMonth.get(exp.monthKey) ?? 0) + exp.amountCents);
  }

  const monthlySeries = monthKeys.map((key) => ({
    monthKey: key,
    label: formatShortMonthLabel(key),
    totalCents: totalsByMonth.get(key) ?? 0,
    isSelected: key === selectedMonthKey,
  }));

  const nonZeroMonths = monthlySeries.filter((m) => m.totalCents > 0);
  const averageCents =
    nonZeroMonths.length > 0
      ? Math.round(
          nonZeroMonths.reduce((sum, item) => sum + item.totalCents, 0) / nonZeroMonths.length,
        )
      : 0;

  const totalMonthCents = monthExpenses.reduce((sum, e) => sum + e.amountCents, 0);
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const totalsByCategory = new Map<string, number>();

  for (const exp of monthExpenses) {
    totalsByCategory.set(exp.categoryId, (totalsByCategory.get(exp.categoryId) ?? 0) + exp.amountCents);
  }

  const categoryBreakdown = Array.from(totalsByCategory.entries())
    .map(([categoryId, amountCents]) => {
      const cat = categoryMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? 'Sem categoria',
        color: cat?.color ?? '#71717a',
        icon: cat?.icon ?? ('tag' as const),
        amountCents,
        percent: totalMonthCents > 0 ? Math.round((amountCents / totalMonthCents) * 100) : 0,
      };
    })
    .sort((a, b) => b.amountCents - a.amountCents);

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-900/60">
        <div className="mb-3 flex items-baseline justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Evolução (6 meses)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {averageCents > 0
                ? `Média mensal: ${formatCurrency(averageCents)}`
                : 'Registre gastos para visualizar a tendência'}
            </p>
          </div>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlySeries} margin={{ top: 10, right: 4, left: -18, bottom: 0 }}>
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 12, fill: '#71717a' }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: '#71717a' }}
                tickFormatter={(value: number) =>
                  value === 0 ? '0' : formatCompactCurrency(value)
                }
              />
              <Tooltip
                cursor={{ fill: 'rgba(113, 113, 122, 0.12)', radius: 10 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const item = payload[0].payload as (typeof monthlySeries)[number];
                  return (
                    <div className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-zinc-800 dark:bg-zinc-950">
                      <p className="font-medium text-zinc-500 dark:text-zinc-400">
                        {item.label}
                      </p>
                      <p className="tabular-nums mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {formatCurrency(item.totalCents)}
                      </p>
                    </div>
                  );
                }}
              />
              {averageCents > 0 && (
                <ReferenceLine
                  y={averageCents}
                  stroke="#71717a"
                  strokeDasharray="4 4"
                  strokeOpacity={0.6}
                />
              )}
              <Bar dataKey="totalCents" radius={[8, 8, 4, 4]} maxBarSize={36}>
                {monthlySeries.map((entry) => (
                  <Cell
                    key={entry.monthKey}
                    fill={entry.isSelected ? '#10b981' : '#3f3f46'}
                    fillOpacity={entry.totalCents > 0 ? 1 : 0.25}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-3xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-900/60">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Por categoria no mês
          </h2>
          <span className="tabular-nums text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {formatCurrency(totalMonthCents)}
          </span>
        </div>

        {categoryBreakdown.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Nenhum gasto lançado neste mês.
          </p>
        ) : (
          <div className="space-y-3.5">
            {categoryBreakdown.map((item) => (
              <div key={item.categoryId} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
                      style={{ backgroundColor: item.color }}
                    >
                      <CategoryIcon name={item.icon} className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                      {item.name}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 shrink-0">
                    <span className="tabular-nums text-xs text-zinc-500 dark:text-zinc-400">
                      {item.percent}%
                    </span>
                    <span className="tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatCurrency(item.amountCents)}
                    </span>
                  </div>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(item.percent, 3)}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
