import type { Category, Expense } from '@/domain/types';
import { formatCurrency } from '@/lib/format';
import { CategoryIcon } from './CategoryIcon';

interface CategoryBreakdownCardProps {
  monthExpenses: Expense[];
  categories: Category[];
  title?: string;
  onSelectCategory?: (categoryId: string) => void;
  activeCategoryId?: string | null;
  footerAction?: React.ReactNode;
}

export function CategoryBreakdownCard({
  monthExpenses,
  categories,
  title = 'Por categoria no mês',
  onSelectCategory,
  activeCategoryId,
  footerAction,
}: CategoryBreakdownCardProps) {
  const totalMonthCents = monthExpenses.reduce((sum, e) => sum + e.amountCents, 0);
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const totalsByCategory = new Map<string, number>();

  for (const exp of monthExpenses) {
    totalsByCategory.set(
      exp.categoryId,
      (totalsByCategory.get(exp.categoryId) ?? 0) + exp.amountCents,
    );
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
    <section className="rounded-3xl border border-zinc-200/80 bg-white p-4 dark:border-line-dark dark:bg-surface-dark lg:p-5">
      <div className="mb-3.5 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</h2>
        <span className="tabular-nums text-xs font-medium text-zinc-500 dark:text-zinc-400">
          {formatCurrency(totalMonthCents)}
        </span>
      </div>

      {categoryBreakdown.length === 0 ? (
        <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
          Nenhum gasto lançado neste mês.
        </p>
      ) : (
        <div className="space-y-3">
          {categoryBreakdown.map((item) => {
            const isSelected = activeCategoryId === item.categoryId;
            const Wrapper = onSelectCategory ? 'button' : 'div';
            return (
              <Wrapper
                key={item.categoryId}
                {...(onSelectCategory
                  ? {
                      type: 'button' as const,
                      onClick: () => onSelectCategory(item.categoryId),
                    }
                  : {})}
                className={`block w-full space-y-1.5 rounded-xl text-left transition ${
                  onSelectCategory
                    ? '-mx-1.5 p-1.5 hover:bg-zinc-100/80 dark:hover:bg-elevated-dark'
                    : ''
                } ${isSelected ? 'bg-zinc-100 dark:bg-selected-dark' : ''}`}
              >
                <div className="flex items-center justify-between gap-2 text-sm">
                  <div className="flex min-w-0 items-center gap-2">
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
                  <div className="flex shrink-0 items-baseline gap-2">
                    <span className="tabular-nums text-xs text-zinc-500 dark:text-zinc-400">
                      {item.percent}%
                    </span>
                    <span className="tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatCurrency(item.amountCents)}
                    </span>
                  </div>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-elevated-dark">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(item.percent, 3)}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </Wrapper>
            );
          })}
        </div>
      )}

      {footerAction && (
        <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-line-dark">
          {footerAction}
        </div>
      )}
    </section>
  );
}
