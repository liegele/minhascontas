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
import { CategoryBreakdownCard } from './CategoryBreakdownCard';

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

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-6">
      <section className="rounded-3xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-900/60 lg:col-span-7 lg:p-6">
        <div className="mb-4 flex items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 lg:text-base">
              Evolução mensal (6 meses)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {averageCents > 0
                ? `Média dos meses com lançamentos: ${formatCurrency(averageCents)}`
                : 'Registre gastos para visualizar a tendência'}
            </p>
          </div>
          {averageCents > 0 && (
            <span className="hidden items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 sm:inline-flex">
              <span className="h-0.5 w-3 border-t border-dashed border-zinc-500" />
              Média
            </span>
          )}
        </div>

        <div className="h-56 w-full lg:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlySeries} margin={{ top: 10, right: 8, left: -14, bottom: 0 }}>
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
                      <p className="font-medium text-zinc-500 dark:text-zinc-400">{item.label}</p>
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
              <Bar dataKey="totalCents" radius={[10, 10, 4, 4]} maxBarSize={44}>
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

      <div className="lg:col-span-5">
        <CategoryBreakdownCard monthExpenses={monthExpenses} categories={categories} />
      </div>
    </div>
  );
}
