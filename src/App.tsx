import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart3,
  Download,
  Moon,
  Plus,
  ReceiptText,
  Sun,
  Tag,
  TrendingDown,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { db, storage } from '@/data';
import type { BackupPayload, Category, CategoryIconName, Expense } from '@/domain/types';
import {
  formatCurrency,
  formatDayLabel,
  getCurrentMonthKey,
  shiftMonthKey,
} from '@/lib/format';
import { applyTheme, getInitialTheme, type ThemeMode } from '@/lib/theme';
import { CategoryIcon } from './components/CategoryIcon';
import { CategoryModal } from './components/CategoryModal';
import { ExpenseModal } from './components/ExpenseModal';
import { MonthPicker } from './components/MonthPicker';

const ChartsView = lazy(() =>
  import('./components/ChartsView').then((mod) => ({ default: mod.ChartsView })),
);

type ActiveTab = 'overview' | 'charts' | 'categories';

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(getCurrentMonthKey);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    void storage.categories.ensureDefaultCategories();
  }, []);

  useEffect(() => {
    setCategoryFilter(null);
  }, [selectedMonthKey]);

  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => setStatusMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  const categories =
    useLiveQuery(async () => {
      const items = await db.categories.orderBy('order').toArray();
      return items.filter((item) => item.deletedAt === null);
    }, []) ?? [];

  const monthExpenses =
    useLiveQuery(async () => {
      const items = await db.expenses.where('monthKey').equals(selectedMonthKey).toArray();
      return items
        .filter((item) => item.deletedAt === null)
        .sort((a, b) =>
          b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt),
        );
    }, [selectedMonthKey]) ?? [];

  const previousMonthKey = shiftMonthKey(selectedMonthKey, -1);
  const previousMonthExpenses =
    useLiveQuery(async () => {
      const items = await db.expenses.where('monthKey').equals(previousMonthKey).toArray();
      return items.filter((item) => item.deletedAt === null);
    }, [previousMonthKey]) ?? [];

  const sixMonthsStart = shiftMonthKey(selectedMonthKey, -5);
  const recentExpenses =
    useLiveQuery(async () => {
      const items = await db.expenses
        .where('monthKey')
        .between(sixMonthsStart, selectedMonthKey, true, true)
        .toArray();
      return items.filter((item) => item.deletedAt === null);
    }, [sixMonthsStart, selectedMonthKey]) ?? [];

  const categoryById = useMemo(
    () => new Map(categories.map((cat) => [cat.id, cat])),
    [categories],
  );

  const totalMonthCents = useMemo(
    () => monthExpenses.reduce((sum, item) => sum + item.amountCents, 0),
    [monthExpenses],
  );

  const totalPrevMonthCents = useMemo(
    () => previousMonthExpenses.reduce((sum, item) => sum + item.amountCents, 0),
    [previousMonthExpenses],
  );

  const variationPercent = useMemo(() => {
    if (totalPrevMonthCents === 0) return null;
    return Math.round(((totalMonthCents - totalPrevMonthCents) / totalPrevMonthCents) * 100);
  }, [totalMonthCents, totalPrevMonthCents]);

  const filteredExpenses = useMemo(() => {
    if (!categoryFilter) return monthExpenses;
    return monthExpenses.filter((item) => item.categoryId === categoryFilter);
  }, [monthExpenses, categoryFilter]);

  const activeMonthCategoryIds = useMemo(() => {
    const ids = new Set<string>();
    for (const exp of monthExpenses) {
      ids.add(exp.categoryId);
    }
    return ids;
  }, [monthExpenses]);

  const monthTotalsByCategory = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const exp of monthExpenses) {
      const prev = map.get(exp.categoryId) ?? { total: 0, count: 0 };
      map.set(exp.categoryId, { total: prev.total + exp.amountCents, count: prev.count + 1 });
    }
    return map;
  }, [monthExpenses]);

  function openNewExpense() {
    setEditingExpense(null);
    setExpenseModalOpen(true);
  }

  function openEditExpense(expense: Expense) {
    setEditingExpense(expense);
    setExpenseModalOpen(true);
  }

  async function handleSaveExpense(data: {
    amountCents: number;
    description: string;
    categoryId: string;
    date: string;
  }) {
    if (editingExpense) {
      await storage.expenses.update(editingExpense.id, data);
      setStatusMessage('Gasto atualizado.');
    } else {
      await storage.expenses.create(data);
      setStatusMessage('Gasto adicionado.');
    }
  }

  async function handleDeleteExpense(id: string) {
    await storage.expenses.softDelete(id);
    setStatusMessage('Gasto removido.');
  }

  async function handleSaveCategory(data: {
    name: string;
    color: string;
    icon: CategoryIconName;
  }) {
    if (editingCategory) {
      await storage.categories.update(editingCategory.id, data);
      setStatusMessage('Categoria atualizada.');
    } else {
      await storage.categories.create(data);
      setStatusMessage('Categoria criada.');
    }
  }

  async function handleDeleteCategory(id: string) {
    await storage.categories.softDelete(id);
    setStatusMessage('Categoria removida.');
  }

  async function handleExportBackup() {
    const payload = await storage.exportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `minhascontas-backup-${selectedMonthKey}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Backup exportado em JSON.');
  }

  async function handleImportBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      const result = await storage.importBackup(parsed);
      setStatusMessage(
        `Backup importado: ${result.expenses} gastos e ${result.categories} categorias.`,
      );
    } catch {
      setStatusMessage('Não foi possível importar o arquivo selecionado.');
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div className="min-h-dvh bg-zinc-50 text-zinc-950 transition-colors dark:bg-zinc-950 dark:text-zinc-50">
      <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pt-4 pb-28">
        <header className="mb-4 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              Minhas Contas
            </h1>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Local · IndexedDB
            </p>
          </div>

          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
            className="flex h-10 w-10 items-center justify-center rounded-2xl border border-zinc-200/80 bg-white text-zinc-600 transition hover:bg-zinc-100 active:scale-95 dark:border-zinc-800/80 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <div className="mb-4">
          <MonthPicker monthKey={selectedMonthKey} onChange={setSelectedMonthKey} />
        </div>

        {statusMessage && (
          <div className="mb-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {statusMessage}
          </div>
        )}

        <main className="flex-1">
          {activeTab === 'overview' && (
            <div className="space-y-4">
              <section className="rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-zinc-800/80 dark:bg-zinc-900/70">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Total gasto no mês
                    </span>
                    <p className="tabular-nums mt-1 text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                      {formatCurrency(totalMonthCents)}
                    </p>
                  </div>

                  {variationPercent !== null && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                        variationPercent <= 0
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {variationPercent <= 0 ? (
                        <TrendingDown className="h-3.5 w-3.5" />
                      ) : (
                        <TrendingUp className="h-3.5 w-3.5" />
                      )}
                      {variationPercent > 0 ? `+${variationPercent}%` : `${variationPercent}%`}
                    </span>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                  <span>
                    {monthExpenses.length}{' '}
                    {monthExpenses.length === 1 ? 'lançamento' : 'lançamentos'}
                  </span>
                  {totalPrevMonthCents > 0 && (
                    <span className="tabular-nums">
                      Mês anterior: {formatCurrency(totalPrevMonthCents)}
                    </span>
                  )}
                </div>
              </section>

              {activeMonthCategoryIds.size > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter(null)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      categoryFilter === null
                        ? 'bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950'
                        : 'border border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
                    }`}
                  >
                    Todas
                  </button>
                  {categories
                    .filter((cat) => activeMonthCategoryIds.has(cat.id))
                    .map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setCategoryFilter((prev) => (prev === cat.id ? null : cat.id))
                        }
                        className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                          categoryFilter === cat.id
                            ? 'bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950'
                            : 'border border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        {cat.name}
                      </button>
                    ))}
                </div>
              )}

              <section className="space-y-2">
                {filteredExpenses.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 bg-white/50 px-6 py-12 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
                      <ReceiptText className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                      Nenhum gasto neste mês
                    </p>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Toque no botão + para registrar seu primeiro gasto em segundos.
                    </p>
                    <button
                      type="button"
                      onClick={openNewExpense}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 active:scale-95"
                    >
                      <Plus className="h-4 w-4" />
                      Registrar gasto
                    </button>
                  </div>
                ) : (
                  filteredExpenses.map((expense) => {
                    const cat = categoryById.get(expense.categoryId);
                    return (
                      <button
                        key={expense.id}
                        type="button"
                        onClick={() => openEditExpense(expense)}
                        className="flex w-full items-center gap-3 rounded-2xl border border-zinc-200/80 bg-white px-3.5 py-3 text-left transition hover:border-zinc-300 active:scale-[0.99] dark:border-zinc-800/80 dark:bg-zinc-900/60 dark:hover:border-zinc-700"
                      >
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                          style={{ backgroundColor: cat?.color ?? '#71717a' }}
                        >
                          <CategoryIcon name={cat?.icon ?? 'tag'} className="h-4 w-4" />
                        </span>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {expense.description}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {cat?.name ?? 'Sem categoria'} · {formatDayLabel(expense.date)}
                          </p>
                        </div>

                        <span className="tabular-nums shrink-0 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {formatCurrency(expense.amountCents)}
                        </span>
                      </button>
                    );
                  })
                )}
              </section>
            </div>
          )}

          {activeTab === 'charts' && (
            <Suspense
              fallback={
                <div className="rounded-3xl border border-zinc-200/80 bg-white p-8 text-center text-xs text-zinc-500 dark:border-zinc-800/80 dark:bg-zinc-900/60 dark:text-zinc-400">
                  Carregando gráficos...
                </div>
              }
            >
              <ChartsView
                selectedMonthKey={selectedMonthKey}
                monthExpenses={monthExpenses}
                recentExpenses={recentExpenses}
                categories={categories}
              />
            </Suspense>
          )}

          {activeTab === 'categories' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Categorias
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Toque em uma categoria para editar
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCategory(null);
                    setCategoryModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nova
                </button>
              </div>

              <div className="space-y-2">
                {categories.map((cat) => {
                  const summary = monthTotalsByCategory.get(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setEditingCategory(cat);
                        setCategoryModalOpen(true);
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl border border-zinc-200/80 bg-white px-3.5 py-3 text-left transition hover:border-zinc-300 active:scale-[0.99] dark:border-zinc-800/80 dark:bg-zinc-900/60 dark:hover:border-zinc-700"
                    >
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: cat.color }}
                      >
                        <CategoryIcon name={cat.icon} className="h-4 w-4" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                          {cat.name}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {summary
                            ? `${summary.count} ${summary.count === 1 ? 'gasto' : 'gastos'} no mês`
                            : 'Sem gastos no mês'}
                        </p>
                      </div>

                      <span className="tabular-nums text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                        {formatCurrency(summary?.total ?? 0)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <section className="rounded-3xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-900/60">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Dados locais (Backup)
                </h3>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Seus dados ficam salvos neste dispositivo (IndexedDB). Exporte periodicamente até
                  ativarmos a sincronização com Appwrite.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleExportBackup()}
                    className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100 active:scale-95 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Exportar JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100 active:scale-95 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Importar JSON
                  </button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept="application/json"
                    onChange={(e) => void handleImportBackup(e)}
                    className="hidden"
                  />
                </div>
              </section>
            </div>
          )}
        </main>
      </div>

      {/* Floating Quick-Add Button */}
      <button
        type="button"
        onClick={openNewExpense}
        aria-label="Novo gasto"
        className="fixed right-5 bottom-24 z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500 text-zinc-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 active:scale-95 sm:right-[calc(50%-12.5rem)]"
      >
        <Plus className="h-6 w-6 stroke-[2.5]" />
      </button>

      {/* Mobile-First Bottom Navigation */}
      <nav
        aria-label="Navegação principal"
        className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200/80 bg-white/90 px-4 pt-2 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/90"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`flex flex-col items-center gap-1 rounded-2xl py-1.5 text-[11px] font-medium transition ${
              activeTab === 'overview'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <ReceiptText className="h-5 w-5" />
            Gastos
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('charts')}
            className={`flex flex-col items-center gap-1 rounded-2xl py-1.5 text-[11px] font-medium transition ${
              activeTab === 'charts'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <BarChart3 className="h-5 w-5" />
            Gráficos
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={`flex flex-col items-center gap-1 rounded-2xl py-1.5 text-[11px] font-medium transition ${
              activeTab === 'categories'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Tag className="h-5 w-5" />
            Categorias
          </button>
        </div>
      </nav>

      <ExpenseModal
        open={expenseModalOpen}
        categories={categories}
        selectedMonthKey={selectedMonthKey}
        editingExpense={editingExpense}
        onClose={() => setExpenseModalOpen(false)}
        onSave={handleSaveExpense}
        onDelete={handleDeleteExpense}
      />

      <CategoryModal
        open={categoryModalOpen}
        editingCategory={editingCategory}
        onClose={() => setCategoryModalOpen(false)}
        onSave={handleSaveCategory}
        onDelete={handleDeleteCategory}
      />
    </div>
  );
}
export default App;
