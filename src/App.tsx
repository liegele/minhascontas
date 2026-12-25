import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Download,
  Moon,
  Plus,
  ReceiptText,
  RefreshCw,
  Repeat,
  Search,
  Sun,
  Tag,
  TrendingDown,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { db, storage } from '@/data';
import {
  formatAppwriteError,
  getCurrentUser,
  subscribeToAppwriteRealtime,
  syncWithAppwrite,
  type AuthUser,
} from '@/data/appwrite';
import {
  isExpensePaid,
  type BackupPayload,
  type Category,
  type CategoryIconName,
  type Expense,
  type RecurringEditScope,
} from '@/domain/types';
import { isAppwriteConfigured } from '@/lib/appwrite';
import {
  diffIsoDays,
  formatCurrency,
  formatDayLabel,
  getCurrentMonthKey,
  getLastNMonthKeys,
  getTodayIsoDate,
  shiftMonthKey,
} from '@/lib/format';
import { applyTheme, getInitialTheme, type ThemeMode } from '@/lib/theme';
import { AccountModal, type SyncState } from './components/AccountModal';
import { CategoryBreakdownCard } from './components/CategoryBreakdownCard';
import { CategoryIcon } from './components/CategoryIcon';
import { CategoryModal } from './components/CategoryModal';
import { ExpenseModal, type ExpenseModalSubmitPayload } from './components/ExpenseModal';
import { MonthPicker } from './components/MonthPicker';

const ChartsView = lazy(() =>
  import('./components/ChartsView').then((mod) => ({ default: mod.ChartsView })),
);

type ActiveTab = 'overview' | 'charts' | 'categories';
type ExpenseTypeFilter = 'all' | 'unpaid' | 'fixed' | 'variable';

const TAB_META: Record<ActiveTab, { label: string; subtitle: string }> = {
  overview: {
    label: 'Gastos',
    subtitle: 'Acompanhe seus lançamentos e a divisão entre fixos e variáveis',
  },
  charts: {
    label: 'Gráficos',
    subtitle: 'Evolução dos últimos 6 meses e distribuição por categoria',
  },
  categories: {
    label: 'Categorias',
    subtitle: 'Personalize suas categorias e faça backup dos dados locais',
  },
};

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(getCurrentMonthKey);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<ExpenseTypeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const runCloudSync = useCallback(
    async (userId: string, showSuccessToast = false) => {
      if (!isAppwriteConfigured) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncState('offline');
        return;
      }

      setSyncState('syncing');
      setSyncError(null);
      try {
        const result = await syncWithAppwrite(userId);
        setLastSyncedAt(result.syncedAt);
        setSyncState('synced');
        if (showSuccessToast) {
          setStatusMessage(
            result.pushed + result.pulled > 0
              ? `Sincronizado (${result.pushed} enviados, ${result.pulled} recebidos).`
              : 'Tudo já está atualizado com a nuvem.',
          );
        }
      } catch (err) {
        setSyncState(
          typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
        );
        setSyncError(formatAppwriteError(err));
      }
    },
    [],
  );

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    void storage.categories.ensureDefaultCategories();
  }, []);

  useEffect(() => {
    if (!isAppwriteConfigured) return;
    let active = true;
    void getCurrentUser().then((user) => {
      if (!active) return;
      setAuthUser(user);
      if (user) {
        void runCloudSync(user.id);
      }
    });
    return () => {
      active = false;
    };
  }, [runCloudSync]);

  // Option A: automatically materialize active recurring expenses for the visible 6-month window.
  useEffect(() => {
    const visibleMonths = getLastNMonthKeys(selectedMonthKey, 6);
    void storage.recurring.materializeForMonths(visibleMonths);
  }, [selectedMonthKey]);

  useEffect(() => {
    setCategoryFilter(null);
    setTypeFilter('all');
    setSearchQuery('');
  }, [selectedMonthKey]);

  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => setStatusMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  const openNewExpense = useCallback(() => {
    setEditingExpense(null);
    setExpenseModalOpen(true);
  }, []);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (expenseModalOpen || categoryModalOpen || accountModalOpen) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key.toLowerCase() === 'n') {
        event.preventDefault();
        openNewExpense();
      }
    }
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [expenseModalOpen, categoryModalOpen, accountModalOpen, openNewExpense]);

  const pendingSyncCount =
    useLiveQuery(async () => {
      const [cats, recs, exps] = await Promise.all([
        db.categories.filter((c) => c.syncStatus !== 'synced').count(),
        db.recurringExpenses.filter((r) => r.syncStatus !== 'synced').count(),
        db.expenses.filter((e) => e.syncStatus !== 'synced').count(),
      ]);
      return cats + recs + exps;
    }, []) ?? 0;

  // Debounced auto-sync whenever local mutations occur while signed in.
  useEffect(() => {
    if (!authUser || pendingSyncCount === 0) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncState('offline');
      return;
    }
    const timer = window.setTimeout(() => {
      void runCloudSync(authUser.id);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [authUser, pendingSyncCount, runCloudSync]);

  // Realtime WebSocket subscription + reconnect / focus / visibility catch-up sync.
  useEffect(() => {
    if (!authUser) return;
    const userId = authUser.id;

    const unsubscribeRealtime = subscribeToAppwriteRealtime({
      onRemoteUpdate: (syncedAt) => {
        setLastSyncedAt(syncedAt);
        setSyncState('synced');
      },
      onReconnect: () => {
        void runCloudSync(userId);
      },
    });

    function handleOnline() {
      void runCloudSync(userId);
    }
    function handleOffline() {
      setSyncState('offline');
    }
    function handleFocus() {
      void runCloudSync(userId);
    }
    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        void runCloudSync(userId);
      }
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      unsubscribeRealtime();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [authUser, runCloudSync]);

  function handleAuthChange(nextUser: AuthUser | null) {
    setAuthUser(nextUser);
    setSyncError(null);
    if (nextUser) {
      setStatusMessage(`Conectado como ${nextUser.email}. Sincronizando...`);
      void runCloudSync(nextUser.id, true);
    } else {
      setSyncState('idle');
      setLastSyncedAt(null);
      setStatusMessage('Sessão encerrada. Seus dados continuam salvos localmente.');
    }
  }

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

  const todayIsoDate = getTodayIsoDate();

  const {
    totalMonthCents,
    fixedMonthCents,
    variableMonthCents,
    fixedCount,
    paidMonthCents,
    unpaidMonthCents,
    unpaidCount,
    overdueCount,
    dueTodayCount,
    urgentUnpaidCents,
  } = useMemo(() => {
    let fixed = 0;
    let variable = 0;
    let countFixed = 0;
    let paidTotal = 0;
    let unpaidTotal = 0;
    let countUnpaid = 0;
    let countOverdue = 0;
    let countDueToday = 0;
    let urgentTotal = 0;

    for (const item of monthExpenses) {
      if (item.isFixed) {
        fixed += item.amountCents;
        countFixed += 1;
      } else {
        variable += item.amountCents;
      }

      if (isExpensePaid(item)) {
        paidTotal += item.amountCents;
      } else {
        unpaidTotal += item.amountCents;
        countUnpaid += 1;
        const deltaDays = diffIsoDays(todayIsoDate, item.date);
        if (deltaDays < 0) {
          countOverdue += 1;
          urgentTotal += item.amountCents;
        } else if (deltaDays === 0) {
          countDueToday += 1;
          urgentTotal += item.amountCents;
        }
      }
    }

    return {
      totalMonthCents: fixed + variable,
      fixedMonthCents: fixed,
      variableMonthCents: variable,
      fixedCount: countFixed,
      paidMonthCents: paidTotal,
      unpaidMonthCents: unpaidTotal,
      unpaidCount: countUnpaid,
      overdueCount: countOverdue,
      dueTodayCount: countDueToday,
      urgentUnpaidCents: urgentTotal,
    };
  }, [monthExpenses, todayIsoDate]);

  const fixedPercent =
    totalMonthCents > 0 ? Math.round((fixedMonthCents / totalMonthCents) * 100) : 0;
  const variablePercent = totalMonthCents > 0 ? 100 - fixedPercent : 0;

  const totalPrevMonthCents = useMemo(
    () => previousMonthExpenses.reduce((sum, item) => sum + item.amountCents, 0),
    [previousMonthExpenses],
  );

  const variationPercent = useMemo(() => {
    if (totalPrevMonthCents === 0) return null;
    return Math.round(((totalMonthCents - totalPrevMonthCents) / totalPrevMonthCents) * 100);
  }, [totalMonthCents, totalPrevMonthCents]);

  const sixMonthAverageCents = useMemo(() => {
    const keys = getLastNMonthKeys(selectedMonthKey, 6);
    const totals = new Map<string, number>();
    for (const exp of recentExpenses) {
      totals.set(exp.monthKey, (totals.get(exp.monthKey) ?? 0) + exp.amountCents);
    }
    const nonZero = keys.map((k) => totals.get(k) ?? 0).filter((v) => v > 0);
    if (nonZero.length === 0) return 0;
    return Math.round(nonZero.reduce((sum, v) => sum + v, 0) / nonZero.length);
  }, [recentExpenses, selectedMonthKey]);

  const monthTotalsByCategory = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const exp of monthExpenses) {
      const prev = map.get(exp.categoryId) ?? { total: 0, count: 0 };
      map.set(exp.categoryId, { total: prev.total + exp.amountCents, count: prev.count + 1 });
    }
    return map;
  }, [monthExpenses]);

  const topCategorySummary = useMemo(() => {
    let bestId: string | null = null;
    let bestTotal = 0;
    for (const [id, data] of monthTotalsByCategory.entries()) {
      if (data.total > bestTotal) {
        bestTotal = data.total;
        bestId = id;
      }
    }
    if (!bestId || totalMonthCents === 0) return null;
    const cat = categoryById.get(bestId);
    return {
      name: cat?.name ?? 'Sem categoria',
      color: cat?.color ?? '#71717a',
      icon: cat?.icon ?? ('tag' as const),
      total: bestTotal,
      percent: Math.round((bestTotal / totalMonthCents) * 100),
    };
  }, [monthTotalsByCategory, categoryById, totalMonthCents]);

  const filteredExpenses = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const list = monthExpenses.filter((item) => {
      if (categoryFilter && item.categoryId !== categoryFilter) return false;
      if (typeFilter === 'unpaid' && isExpensePaid(item)) return false;
      if (typeFilter === 'fixed' && !item.isFixed) return false;
      if (typeFilter === 'variable' && item.isFixed) return false;
      if (!normalizedQuery) return true;
      const catName = categoryById.get(item.categoryId)?.name.toLowerCase() ?? '';
      return (
        item.description.toLowerCase().includes(normalizedQuery) ||
        catName.includes(normalizedQuery)
      );
    });

    if (typeFilter === 'unpaid') {
      return [...list].sort((a, b) => a.date.localeCompare(b.date));
    }
    return list;
  }, [monthExpenses, categoryFilter, typeFilter, searchQuery, categoryById]);

  const activeMonthCategoryIds = useMemo(() => {
    const ids = new Set<string>();
    for (const exp of monthExpenses) {
      ids.add(exp.categoryId);
    }
    return ids;
  }, [monthExpenses]);

  function openEditExpense(expense: Expense) {
    setEditingExpense(expense);
    setExpenseModalOpen(true);
  }

  async function handleToggleExpensePaid(expense: Expense) {
    const nextPaid = !isExpensePaid(expense);
    await storage.expenses.update(expense.id, { paid: nextPaid });
    setStatusMessage(
      nextPaid
        ? `"${expense.description}" marcado como pago.`
        : `"${expense.description}" marcado como a vencer.`,
    );
  }

  async function handleSaveExpense(data: ExpenseModalSubmitPayload) {
    if (editingExpense) {
      if (editingExpense.recurringId) {
        await storage.recurring.updateInstance(
          editingExpense.id,
          {
            amountCents: data.amountCents,
            description: data.description,
            categoryId: data.categoryId,
            date: data.date,
            paid: data.paid,
          },
          data.editScope,
        );
        setStatusMessage(
          data.editScope === 'future'
            ? 'Gasto fixo atualizado para este e os próximos meses.'
            : 'Gasto atualizado apenas neste mês.',
        );
      } else if (data.isFixed) {
        await storage.recurring.convertExpenseToRecurring(editingExpense.id, {
          amountCents: data.amountCents,
          description: data.description,
          categoryId: data.categoryId,
          date: data.date,
          repeatMonths: data.repeatMonths,
          paid: data.paid,
        });
        await storage.recurring.materializeForMonths(getLastNMonthKeys(selectedMonthKey, 6));
        setStatusMessage('Gasto convertido para fixo mensal.');
      } else {
        await storage.expenses.update(editingExpense.id, {
          amountCents: data.amountCents,
          description: data.description,
          categoryId: data.categoryId,
          date: data.date,
          paid: data.paid,
        });
        setStatusMessage('Gasto atualizado.');
      }
      return;
    }

    if (data.isFixed) {
      await storage.recurring.create({
        amountCents: data.amountCents,
        description: data.description,
        categoryId: data.categoryId,
        date: data.date,
        repeatMonths: data.repeatMonths,
        paid: data.paid,
      });
      await storage.recurring.materializeForMonths(getLastNMonthKeys(selectedMonthKey, 6));
      setStatusMessage(
        data.repeatMonths
          ? `Gasto fixo criado por ${data.repeatMonths} meses.`
          : 'Gasto fixo mensal criado.',
      );
    } else {
      await storage.expenses.create({
        amountCents: data.amountCents,
        description: data.description,
        categoryId: data.categoryId,
        date: data.date,
        paid: data.paid,
      });
      setStatusMessage('Gasto adicionado.');
    }
  }

  async function handleDeleteExpense(id: string, scope: RecurringEditScope) {
    if (editingExpense?.recurringId) {
      await storage.recurring.deleteInstance(id, scope);
      setStatusMessage(
        scope === 'future'
          ? 'Gasto fixo encerrado a partir deste mês.'
          : 'Gasto removido apenas deste mês.',
      );
    } else {
      await storage.expenses.softDelete(id);
      setStatusMessage('Gasto removido.');
    }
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
      await storage.recurring.materializeForMonths(getLastNMonthKeys(selectedMonthKey, 6));
      setStatusMessage(
        `Backup importado: ${result.expenses} gastos, ${result.categories} categorias e ${result.recurringExpenses} fixos.`,
      );
    } catch {
      setStatusMessage('Não foi possível importar o arquivo selecionado.');
    } finally {
      e.target.value = '';
    }
  }

  const navItems: { id: ActiveTab; label: string; icon: typeof ReceiptText }[] = [
    { id: 'overview', label: 'Gastos', icon: ReceiptText },
    { id: 'charts', label: 'Gráficos', icon: BarChart3 },
    { id: 'categories', label: 'Categorias', icon: Tag },
  ];

  const kpiCards = (
    <div className="hidden md:grid md:grid-cols-2 md:gap-4 xl:grid-cols-4">
      <section className="rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-line-dark dark:bg-surface-dark">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Total no mês
          </span>
          {variationPercent !== null && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                variationPercent <= 0
                  ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
              }`}
            >
              {variationPercent <= 0 ? (
                <TrendingDown className="h-3 w-3" />
              ) : (
                <TrendingUp className="h-3 w-3" />
              )}
              {variationPercent > 0 ? `+${variationPercent}%` : `${variationPercent}%`}
            </span>
          )}
        </div>
        <p className="tabular-nums mt-2 text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          {formatCurrency(totalMonthCents)}
        </p>
        <p className="tabular-nums mt-2 text-xs text-zinc-500 dark:text-zinc-400">
          {unpaidCount > 0 ? (
            <>
              Pago: {formatCurrency(paidMonthCents)} · A vencer:{' '}
              <span className="font-medium text-amber-600 dark:text-amber-400">
                {formatCurrency(unpaidMonthCents)}
              </span>
            </>
          ) : (
            <>
              {monthExpenses.length}{' '}
              {monthExpenses.length === 1 ? 'lançamento' : 'lançamentos'}
              {totalPrevMonthCents > 0 && ` · Ant.: ${formatCurrency(totalPrevMonthCents)}`}
            </>
          )}
        </p>
      </section>

      <section className="rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-line-dark dark:bg-surface-dark">
        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Fixos vs. Variáveis
        </span>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <div>
            <p className="tabular-nums text-base font-bold text-blue-600 dark:text-blue-400">
              {formatCurrency(fixedMonthCents)}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Fixos ({fixedPercent}%)
            </p>
          </div>
          <div className="text-right">
            <p className="tabular-nums text-base font-bold text-violet-600 dark:text-violet-400">
              {formatCurrency(variableMonthCents)}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Variáveis ({variablePercent}%)
            </p>
          </div>
        </div>
        <div className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-elevated-dark">
          {totalMonthCents > 0 && (
            <>
              <div
                className="h-full bg-blue-500 transition-all duration-300"
                style={{ width: `${fixedPercent}%` }}
              />
              <div
                className="h-full bg-violet-500 transition-all duration-300"
                style={{ width: `${variablePercent}%` }}
              />
            </>
          )}
        </div>
      </section>

      <section className="rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-line-dark dark:bg-surface-dark">
        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Média mensal (6 meses)
        </span>
        <p className="tabular-nums mt-2 text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          {formatCurrency(sixMonthAverageCents)}
        </p>
        <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
          {sixMonthAverageCents === 0
            ? 'Sem histórico suficiente ainda'
            : totalMonthCents <= sixMonthAverageCents
              ? 'Dentro da média recente'
              : 'Acima da média recente'}
        </p>
      </section>

      <section className="rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-line-dark dark:bg-surface-dark">
        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Maior categoria
        </span>
        {topCategorySummary ? (
          <>
            <div className="mt-2 flex items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: topCategorySummary.color }}
              >
                <CategoryIcon name={topCategorySummary.icon} className="h-4 w-4" />
              </span>
              <span className="truncate text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                {topCategorySummary.name}
              </span>
            </div>
            <p className="tabular-nums mt-2 text-xs text-zinc-500 dark:text-zinc-400">
              {formatCurrency(topCategorySummary.total)} ({topCategorySummary.percent}% do mês)
            </p>
          </>
        ) : (
          <>
            <p className="mt-2 text-lg font-semibold text-zinc-400 dark:text-zinc-600">—</p>
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
              Nenhum gasto registrado
            </p>
          </>
        )}
      </section>
    </div>
  );

  return (
    <div className="min-h-dvh bg-zinc-50 text-zinc-950 transition-colors dark:bg-canvas-dark dark:text-zinc-50">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-zinc-200/80 lg:bg-white/70 lg:px-4 lg:py-6 lg:backdrop-blur-md dark:lg:border-line-dark dark:lg:bg-rail-dark">
        <div className="mb-6 flex items-center gap-3 px-2">
          <img
            src="/icons/icon.svg"
            alt="Minhas Contas"
            className="h-9 w-9 rounded-xl shadow-xs"
          />
          <div className="min-w-0">
            <h1 className="text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              Minhas Contas
            </h1>
            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
              {authUser
                ? syncState === 'syncing'
                  ? 'Sincronizando...'
                  : syncState === 'offline'
                    ? 'Offline · Appwrite'
                    : 'Nuvem · Appwrite'
                : 'Local · IndexedDB'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openNewExpense}
          className="mb-6 flex h-11 w-full items-center justify-between rounded-2xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-500 active:scale-[0.99]"
        >
          <span className="flex items-center gap-2">
            <Plus className="h-4 w-4 stroke-[2.5]" />
            Novo gasto
          </span>
          <kbd className="rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] font-bold text-white">
            N
          </kbd>
        </button>

        <nav aria-label="Navegação desktop" className="flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-zinc-200/80 text-zinc-900 dark:bg-selected-dark dark:text-zinc-100'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-elevated-dark dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="space-y-1.5 border-t border-zinc-200/80 pt-4 dark:border-line-dark">
          <button
            type="button"
            onClick={() => setAccountModalOpen(true)}
            className="flex w-full items-center justify-between gap-2 rounded-2xl border border-zinc-200/80 bg-zinc-50/80 px-3.5 py-2.5 text-left text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-line-dark dark:bg-surface-dark dark:text-zinc-200 dark:hover:bg-elevated-dark"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              {syncState === 'syncing' ? (
                <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-blue-500" />
              ) : syncState === 'offline' || syncState === 'error' ? (
                <CloudOff className="h-4 w-4 shrink-0 text-amber-500" />
              ) : authUser ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-500" />
              ) : (
                <Cloud className="h-4 w-4 shrink-0 text-zinc-400" />
              )}
              <span className="truncate">
                {authUser ? authUser.name : 'Sincronizar na nuvem'}
              </span>
            </span>
            {authUser && pendingSyncCount > 0 && (
              <span className="tabular-nums rounded-full bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                {pendingSyncCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            className="flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-elevated-dark dark:hover:text-zinc-100"
          >
            <span className="flex items-center gap-2.5">
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-elevated-dark dark:hover:text-zinc-100"
          >
            <Download className="h-4 w-4" />
            Exportar backup JSON
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="lg:pl-64">
        <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pt-4 pb-28 sm:max-w-xl md:max-w-3xl lg:max-w-6xl lg:px-8 lg:py-8">
          {/* Mobile Header */}
          <header className="mb-4 flex items-center justify-between lg:hidden">
            <div className="flex items-center gap-2.5">
              <img
                src="/icons/icon.svg"
                alt="Minhas Contas"
                className="h-8 w-8 rounded-xl shadow-xs"
              />
              <div>
                <h1 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                  Minhas Contas
                </h1>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {authUser
                    ? syncState === 'syncing'
                      ? 'Sincronizando...'
                      : syncState === 'offline'
                        ? 'Offline · Appwrite'
                        : 'Nuvem · Appwrite'
                    : 'Local · IndexedDB'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAccountModalOpen(true)}
                aria-label="Sincronização na nuvem"
                className="relative flex h-10 w-10 items-center justify-center rounded-2xl border border-zinc-200/80 bg-white text-zinc-600 transition hover:bg-zinc-100 active:scale-95 dark:border-line-dark dark:bg-surface-dark dark:text-zinc-300 dark:hover:bg-elevated-dark"
              >
                {syncState === 'syncing' ? (
                  <RefreshCw className="h-4 w-4 animate-spin text-blue-500" />
                ) : syncState === 'offline' || syncState === 'error' ? (
                  <CloudOff className="h-4 w-4 text-amber-500" />
                ) : authUser ? (
                  <CheckCircle2 className="h-4 w-4 text-blue-500" />
                ) : (
                  <Cloud className="h-4 w-4" />
                )}
                {authUser && pendingSyncCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[9px] font-bold text-white">
                    {pendingSyncCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
                className="flex h-10 w-10 items-center justify-center rounded-2xl border border-zinc-200/80 bg-white text-zinc-600 transition hover:bg-zinc-100 active:scale-95 dark:border-line-dark dark:bg-surface-dark dark:text-zinc-300 dark:hover:bg-elevated-dark"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </header>

          {/* Mobile Month Picker */}
          <div className="mb-4 lg:hidden">
            <MonthPicker monthKey={selectedMonthKey} onChange={setSelectedMonthKey} />
          </div>

          {/* Desktop Top Bar */}
          <header className="hidden lg:mb-6 lg:flex lg:items-center lg:justify-between lg:gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                {TAB_META[activeTab].label}
              </h2>
              <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
                {TAB_META[activeTab].subtitle}
              </p>
            </div>

            <MonthPicker monthKey={selectedMonthKey} onChange={setSelectedMonthKey} compact />
          </header>

          {statusMessage && (
            <div className="mb-4 rounded-2xl border border-blue-500/25 bg-blue-500/10 px-3.5 py-2.5 text-xs font-medium text-blue-700 dark:text-blue-300">
              {statusMessage}
            </div>
          )}

          <main className="flex-1">
            {activeTab === 'overview' && (
              <div className="space-y-4 lg:space-y-6">
                {/* Mobile Hero Card with Fixed vs Variable Summary */}
                <section className="rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-line-dark dark:bg-surface-dark md:hidden">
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
                            ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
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

                  {/* Fixed vs Variable mini bar */}
                  {totalMonthCents > 0 && (
                    <div className="mt-4 space-y-2 border-t border-zinc-100 pt-3.5 dark:border-line-dark">
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-elevated-dark">
                        <div
                          className="h-full bg-blue-500 transition-all duration-300"
                          style={{ width: `${fixedPercent}%` }}
                        />
                        <div
                          className="h-full bg-violet-500 transition-all duration-300"
                          style={{ width: `${variablePercent}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                          <span className="h-2 w-2 rounded-full bg-blue-500" />
                          Fixos{' '}
                          <strong className="tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                            {formatCurrency(fixedMonthCents)}
                          </strong>
                          <span className="text-zinc-400">({fixedPercent}%)</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                          <span className="h-2 w-2 rounded-full bg-violet-500" />
                          Variáveis{' '}
                          <strong className="tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                            {formatCurrency(variableMonthCents)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-line-dark dark:text-zinc-400">
                    {unpaidCount > 0 ? (
                      <>
                        <span className="tabular-nums">
                          Pago:{' '}
                          <strong className="font-medium text-zinc-700 dark:text-zinc-200">
                            {formatCurrency(paidMonthCents)}
                          </strong>
                        </span>
                        <span className="tabular-nums text-amber-600 dark:text-amber-400">
                          A vencer: <strong>{formatCurrency(unpaidMonthCents)}</strong> ({unpaidCount})
                        </span>
                      </>
                    ) : (
                      <>
                        <span>
                          {monthExpenses.length}{' '}
                          {monthExpenses.length === 1 ? 'lançamento' : 'lançamentos'}
                        </span>
                        {totalPrevMonthCents > 0 && (
                          <span className="tabular-nums">
                            Mês anterior: {formatCurrency(totalPrevMonthCents)}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </section>

                {/* Tablet / Desktop KPI Strip */}
                {kpiCards}

                {/* Urgent Due-Date Reminder Banner (Overdue or Due Today) */}
                {(overdueCount > 0 || dueTodayCount > 0) && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${
                      overdueCount > 0
                        ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {overdueCount > 0 ? (
                        <AlertCircle className="h-4 w-4 shrink-0" />
                      ) : (
                        <Clock className="h-4 w-4 shrink-0" />
                      )}
                      <div>
                        <p className="font-semibold">
                          {overdueCount > 0 && dueTodayCount > 0
                            ? `${overdueCount} em atraso e ${dueTodayCount} vencendo hoje`
                            : overdueCount > 0
                              ? `${overdueCount} ${overdueCount === 1 ? 'conta em atraso' : 'contas em atraso'}`
                              : `${dueTodayCount} ${dueTodayCount === 1 ? 'conta vence hoje' : 'contas vencem hoje'}`}
                        </p>
                        <p className="tabular-nums opacity-85">
                          Total pendente urgente: {formatCurrency(urgentUnpaidCents)}
                        </p>
                      </div>
                    </div>

                    {typeFilter !== 'unpaid' && (
                      <button
                        type="button"
                        onClick={() => setTypeFilter('unpaid')}
                        className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                          overdueCount > 0
                            ? 'bg-rose-500/20 hover:bg-rose-500/30'
                            : 'bg-amber-500/20 hover:bg-amber-500/30'
                        }`}
                      >
                        Ver a vencer
                      </button>
                    )}
                  </div>
                )}

                {/* Responsive 2-Column Workspace on Desktop */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-6">
                  <div className="space-y-3 lg:col-span-7 xl:col-span-8">
                    {monthExpenses.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="relative flex-1 sm:max-w-xs">
                            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                            <input
                              type="text"
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              placeholder="Buscar lançamentos..."
                              className="h-10 w-full rounded-2xl border border-zinc-200/80 bg-white pr-9 pl-10 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-blue-500 dark:border-line-dark dark:bg-surface-dark dark:text-zinc-100 dark:placeholder:text-zinc-500"
                            />
                            {searchQuery && (
                              <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                aria-label="Limpar busca"
                                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-elevated-dark dark:hover:text-zinc-200"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>

                          {(fixedCount > 0 || unpaidCount > 0) && (
                            <div className="inline-flex flex-wrap rounded-xl border border-zinc-200/80 bg-white p-1 dark:border-line-dark dark:bg-surface-dark">
                              {(
                                [
                                  { id: 'all', label: 'Todos' },
                                  ...(unpaidCount > 0
                                    ? [{ id: 'unpaid' as const, label: `A vencer (${unpaidCount})` }]
                                    : []),
                                  ...(fixedCount > 0
                                    ? [
                                        { id: 'fixed' as const, label: 'Fixos' },
                                        { id: 'variable' as const, label: 'Variáveis' },
                                      ]
                                    : []),
                                ] as const
                              ).map((option) => (
                                <button
                                  key={option.id}
                                  type="button"
                                  onClick={() => setTypeFilter(option.id)}
                                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                                    typeFilter === option.id
                                      ? 'bg-zinc-200/90 text-zinc-900 dark:bg-selected-dark dark:text-zinc-100'
                                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                                  }`}
                                >
                                  {option.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {activeMonthCategoryIds.size > 1 && (
                          <div className="flex gap-1.5 overflow-x-auto pb-1">
                            <button
                              type="button"
                              onClick={() => setCategoryFilter(null)}
                              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                                categoryFilter === null
                                  ? 'border border-zinc-300 bg-zinc-200/90 text-zinc-900 dark:border-zinc-600 dark:bg-selected-dark dark:text-zinc-100'
                                  : 'border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 dark:border-line-dark dark:bg-surface-dark dark:text-zinc-400 dark:hover:bg-elevated-dark'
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
                                    setCategoryFilter((prev) =>
                                      prev === cat.id ? null : cat.id,
                                    )
                                  }
                                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                                    categoryFilter === cat.id
                                      ? 'border border-zinc-300 bg-zinc-200/90 text-zinc-900 dark:border-zinc-600 dark:bg-selected-dark dark:text-zinc-100'
                                      : 'border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 dark:border-line-dark dark:bg-surface-dark dark:text-zinc-400 dark:hover:bg-elevated-dark'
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
                      </div>
                    )}

                    <section className="space-y-2">
                      {filteredExpenses.length === 0 ? (
                        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 bg-white/50 px-6 py-12 text-center dark:border-line-dark dark:bg-surface-dark/50 lg:py-16">
                          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-500 dark:bg-elevated-dark dark:text-zinc-400">
                            <ReceiptText className="h-5 w-5" />
                          </div>
                          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                            {monthExpenses.length === 0
                              ? 'Nenhum gasto neste mês'
                              : 'Nenhum gasto encontrado com esse filtro'}
                          </p>
                          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                            {monthExpenses.length === 0
                              ? 'Registre seu primeiro gasto em segundos para começar o acompanhamento.'
                              : 'Tente limpar a busca ou selecionar outro filtro.'}
                          </p>
                          {monthExpenses.length === 0 ? (
                            <button
                              type="button"
                              onClick={openNewExpense}
                              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 active:scale-95"
                            >
                              <Plus className="h-4 w-4" />
                              Registrar gasto
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                setCategoryFilter(null);
                                setTypeFilter('all');
                              }}
                              className="mt-4 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-line-dark dark:bg-surface-dark dark:text-zinc-200 dark:hover:bg-elevated-dark"
                            >
                              Limpar filtros
                            </button>
                          )}
                        </div>
                      ) : (
                        filteredExpenses.map((expense) => {
                          const cat = categoryById.get(expense.categoryId);
                          const paid = isExpensePaid(expense);
                          const daysUntilDue = diffIsoDays(todayIsoDate, expense.date);
                          const isOverdue = !paid && daysUntilDue < 0;
                          const isDueToday = !paid && daysUntilDue === 0;
                          const isDueSoon = !paid && daysUntilDue > 0 && daysUntilDue <= 3;

                          return (
                            <div
                              key={expense.id}
                              className={`flex w-full items-center gap-2.5 rounded-2xl border bg-white px-3 py-2.5 transition dark:bg-surface-dark lg:px-3.5 lg:py-3 ${
                                isOverdue
                                  ? 'border-rose-500/35 hover:border-rose-500/50'
                                  : isDueToday
                                    ? 'border-amber-500/35 hover:border-amber-500/50'
                                    : 'border-zinc-200/80 hover:border-zinc-300 dark:border-line-dark dark:hover:bg-elevated-dark'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => void handleToggleExpensePaid(expense)}
                                aria-label={
                                  paid
                                    ? `Marcar ${expense.description} como a vencer`
                                    : `Marcar ${expense.description} como pago`
                                }
                                title={paid ? 'Pago (clique para marcar a vencer)' : 'Marcar como pago'}
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition active:scale-90 ${
                                  paid
                                    ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-500'
                                    : isOverdue
                                      ? 'border-rose-500 bg-rose-500/10 text-transparent hover:border-rose-400 hover:text-rose-500/70'
                                      : isDueToday
                                        ? 'border-amber-500 bg-amber-500/10 text-transparent hover:border-amber-400 hover:text-amber-500/70'
                                        : 'border-zinc-300 bg-transparent text-transparent hover:border-blue-500 hover:text-blue-500/60 dark:border-zinc-600 dark:hover:border-blue-400'
                                }`}
                              >
                                <Check className="h-3.5 w-3.5 stroke-[3]" />
                              </button>

                              <button
                                type="button"
                                onClick={() => openEditExpense(expense)}
                                className="flex min-w-0 flex-1 items-center gap-3 text-left"
                              >
                                <span
                                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition ${
                                    paid ? 'opacity-80' : ''
                                  }`}
                                  style={{ backgroundColor: cat?.color ?? '#71717a' }}
                                >
                                  <CategoryIcon name={cat?.icon ?? 'tag'} className="h-4 w-4" />
                                </span>

                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p
                                      className={`truncate text-sm font-medium ${
                                        paid
                                          ? 'text-zinc-600 dark:text-zinc-300'
                                          : 'text-zinc-950 dark:text-zinc-50'
                                      }`}
                                    >
                                      {expense.description}
                                    </p>
                                    {expense.isFixed && (
                                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                                        <Repeat className="h-2.5 w-2.5" />
                                        {expense.installmentNumber && expense.totalInstallments
                                          ? `${expense.installmentNumber}/${expense.totalInstallments}`
                                          : 'Fixo'}
                                      </span>
                                    )}
                                    {isOverdue && (
                                      <span className="inline-flex shrink-0 items-center rounded-full bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                                        Atrasado
                                      </span>
                                    )}
                                    {isDueToday && (
                                      <span className="inline-flex shrink-0 items-center rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                        Vence hoje
                                      </span>
                                    )}
                                    {isDueSoon && (
                                      <span className="inline-flex shrink-0 items-center rounded-full bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 dark:bg-selected-dark dark:text-zinc-300">
                                        {daysUntilDue === 1
                                          ? 'Amanhã'
                                          : `Em ${daysUntilDue} dias`}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                    {cat?.name ?? 'Sem categoria'} ·{' '}
                                    {expense.isFixed || !paid ? 'Venc. ' : ''}
                                    {formatDayLabel(expense.date)}
                                  </p>
                                </div>

                                <span
                                  className={`tabular-nums shrink-0 text-sm font-semibold lg:text-base ${
                                    paid
                                      ? 'text-zinc-500 dark:text-zinc-400'
                                      : 'text-zinc-950 dark:text-zinc-50'
                                  }`}
                                >
                                  {formatCurrency(expense.amountCents)}
                                </span>
                              </button>
                            </div>
                          );
                        })
                      )}
                    </section>
                  </div>

                  {/* Desktop Right Column: Live Category Breakdown */}
                  <div className="hidden lg:sticky lg:top-8 lg:col-span-5 lg:block xl:col-span-4">
                    <CategoryBreakdownCard
                      monthExpenses={monthExpenses}
                      categories={categories}
                      activeCategoryId={categoryFilter}
                      onSelectCategory={(id) =>
                        setCategoryFilter((prev) => (prev === id ? null : id))
                      }
                      footerAction={
                        <button
                          type="button"
                          onClick={() => setActiveTab('charts')}
                          className="flex w-full items-center justify-between text-xs font-medium text-blue-600 transition hover:text-blue-500 dark:text-blue-400 dark:hover:text-blue-300"
                        >
                          <span>Ver evolução de 6 meses</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'charts' && (
              <div className="space-y-4 lg:space-y-6">
                {kpiCards}
                <Suspense
                  fallback={
                    <div className="rounded-3xl border border-zinc-200/80 bg-white p-8 text-center text-xs text-zinc-500 dark:border-line-dark dark:bg-surface-dark dark:text-zinc-400">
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
              </div>
            )}

            {activeTab === 'categories' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div className="lg:hidden">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Categorias
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Toque em uma categoria para editar
                    </p>
                  </div>
                  <p className="hidden text-sm text-zinc-500 dark:text-zinc-400 lg:block">
                    Clique em qualquer categoria para personalizar nome, cor ou ícone.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCategory(null);
                      setCategoryModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 active:scale-95"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Nova categoria
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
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
                        className="flex w-full items-center gap-3 rounded-2xl border border-zinc-200/80 bg-white px-4 py-3.5 text-left transition hover:border-zinc-300 hover:bg-zinc-50/70 active:scale-[0.99] dark:border-line-dark dark:bg-surface-dark dark:hover:bg-elevated-dark"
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

                <section className="max-w-xl rounded-3xl border border-zinc-200/80 bg-white p-5 dark:border-line-dark dark:bg-surface-dark">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Nuvem & Backup local
                    </h3>
                    <button
                      type="button"
                      onClick={() => setAccountModalOpen(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 transition hover:underline dark:text-blue-400"
                    >
                      <Cloud className="h-3.5 w-3.5" />
                      {authUser ? 'Gerenciar conta' : 'Conectar Appwrite'}
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {authUser
                      ? `Conectado como ${authUser.email}. Seus dados sincronizam automaticamente com o Appwrite Cloud e também ficam em cache offline.`
                      : 'Seus dados ficam salvos localmente no IndexedDB. Conecte sua conta Appwrite para sincronizar entre dispositivos ou exporte um backup JSON.'}
                  </p>
                  <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleExportBackup()}
                      className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100 active:scale-95 dark:border-line-dark dark:bg-canvas-dark dark:text-zinc-200 dark:hover:bg-elevated-dark"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Exportar JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => importInputRef.current?.click()}
                      className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100 active:scale-95 dark:border-line-dark dark:bg-canvas-dark dark:text-zinc-200 dark:hover:bg-elevated-dark"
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
      </div>

      {/* Mobile Floating Quick-Add Button */}
      <button
        type="button"
        onClick={openNewExpense}
        aria-label="Novo gasto"
        className="fixed right-5 bottom-24 z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500 active:scale-95 lg:hidden"
      >
        <Plus className="h-6 w-6 stroke-[2.5]" />
      </button>

      {/* Mobile-First Bottom Navigation */}
      <nav
        aria-label="Navegação principal"
        className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200/80 bg-white/90 px-4 pt-2 backdrop-blur-md dark:border-line-dark dark:bg-rail-dark/95 lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center gap-1 rounded-2xl py-1.5 text-[11px] font-medium transition ${
                  isActive
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </button>
            );
          })}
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

      <AccountModal
        open={accountModalOpen}
        user={authUser}
        syncState={syncState}
        syncError={syncError}
        pendingCount={pendingSyncCount}
        lastSyncedAt={lastSyncedAt}
        onClose={() => setAccountModalOpen(false)}
        onAuthChange={handleAuthChange}
        onSyncNow={async () => {
          if (authUser) {
            await runCloudSync(authUser.id, true);
          }
        }}
      />
    </div>
  );
}

export default App;
