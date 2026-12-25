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
  const totalsByMonth = new Map<string, { fixedCents: number; variableCents: number }>();

  for (const exp of recentExpenses) {
    const prev = totalsByMonth.get(exp.monthKey) ?? { fixedCents: 0, variableCents: 0 };
    if (exp.isFixed) {
      prev.fixedCents += exp.amountCents;
    } else {
      prev.variableCents += exp.amountCents;
    }
    totalsByMonth.set(exp.monthKey, prev);
  }

  const monthlySeries = monthKeys.map((key) => {
    const entry = totalsByMonth.get(key) ?? { fixedCents: 0, variableCents: 0 };
    return {
      monthKey: key,
      label: formatShortMonthLabel(key),
      fixedCents: entry.fixedCents,
      variableCents: entry.variableCents,
      totalCents: entry.fixedCents + entry.variableCents,
      isSelected: key === selectedMonthKey,
    };
  });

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
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 lg:text-base">
              Evolução mensal (6 meses)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {averageCents > 0
                ? `Média mensal: ${formatCurrency(averageCents)}`
                : 'Registre gastos para visualizar a tendência'}
            </p>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              Fixos
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-indigo-500" />
              Variáveis
            </span>
          </div>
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
                    <div className="min-w-36 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-xs shadow-lg dark:border-zinc-800 dark:bg-zinc-950">
                      <p className="font-medium text-zinc-500 dark:text-zinc-400">{item.label}</p>
                      <p className="tabular-nums mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {formatCurrency(item.totalCents)}
                      </p>
                      <div className="mt-1.5 space-y-0.5 border-t border-zinc-100 pt-1.5 dark:border-zinc-800">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-emerald-600 dark:text-emerald-400">Fixos</span>
                          <span className="tabular-nums font-medium text-zinc-700 dark:text-zinc-300">
                            {formatCurrency(item.fixedCents)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-indigo-600 dark:text-indigo-400">Variáveis</span>
                          <span className="tabular-nums font-medium text-zinc-700 dark:text-zinc-300">
                            {formatCurrency(item.variableCents)}
                          </span>
                        </div>
                      </div>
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
              <Bar dataKey="fixedCents" stackId="expenses" maxBarSize={44} radius={[0, 0, 4, 4]}>
                {monthlySeries.map((entry) => (
                  <Cell
                    key={`fixed-${entry.monthKey}`}
                    fill="#10b981"
                    fillOpacity={entry.isSelected ? 1 : 0.45}
                  />
                ))}
              </Bar>
              <Bar dataKey="variableCents" stackId="expenses" maxBarSize={44} radius={[8, 8, 0, 0]}>
                {monthlySeries.map((entry) => (
                  <Cell
                    key={`var-${entry.monthKey}`}
                    fill="#6366f1"
                    fillOpacity={entry.isSelected ? 1 : 0.45}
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
