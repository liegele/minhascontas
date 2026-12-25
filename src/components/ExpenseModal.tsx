import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Repeat, Trash2, X } from 'lucide-react';
import { isExpensePaid, type Category, type Expense, type RecurringEditScope } from '@/domain/types';
import {
  formatCentsForInput,
  formatShortMonthYear,
  getCurrentMonthKey,
  getDayFromDate,
  getMonthKeyFromDate,
  getTodayIsoDate,
  parseCurrencyInputToCents,
  shiftMonthKey,
} from '@/lib/format';
import { CategoryIcon } from './CategoryIcon';

export interface ExpenseModalSubmitPayload {
  amountCents: number;
  description: string;
  categoryId: string;
  date: string;
  isFixed: boolean;
  repeatMonths: number | null;
  paid: boolean;
  editScope: RecurringEditScope;
}

interface ExpenseModalProps {
  open: boolean;
  categories: Category[];
  selectedMonthKey: string;
  editingExpense: Expense | null;
  onClose: () => void;
  onSave: (data: ExpenseModalSubmitPayload) => Promise<void>;
  onDelete?: (id: string, scope: RecurringEditScope) => Promise<void>;
}

function getDefaultDateForMonth(monthKey: string): string {
  if (monthKey === getCurrentMonthKey()) {
    return getTodayIsoDate();
  }
  return `${monthKey}-01`;
}

export function ExpenseModal({
  open,
  categories,
  selectedMonthKey,
  editingExpense,
  onClose,
  onSave,
  onDelete,
}: ExpenseModalProps) {
  const [amountCents, setAmountCents] = useState(0);
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [isFixed, setIsFixed] = useState(false);
  const [hasEndLimit, setHasEndLimit] = useState(false);
  const [repeatMonths, setRepeatMonths] = useState(12);
  const [paid, setPaid] = useState(true);
  const [paidTouched, setPaidTouched] = useState(false);
  const [editScope, setEditScope] = useState<RecurringEditScope>('single');
  const [submitting, setSubmitting] = useState(false);
  const amountInputRef = useRef<HTMLInputElement>(null);

  const isEditingRecurring = Boolean(editingExpense?.recurringId);

  useEffect(() => {
    if (!open) return;

    if (editingExpense) {
      setAmountCents(editingExpense.amountCents);
      setDescription(editingExpense.description);
      setCategoryId(editingExpense.categoryId);
      setDate(editingExpense.date);
      setIsFixed(Boolean(editingExpense.isFixed));
      const finite =
        editingExpense.totalInstallments !== null &&
        editingExpense.totalInstallments !== undefined &&
        editingExpense.totalInstallments >= 2;
      setHasEndLimit(finite);
      setRepeatMonths(finite ? (editingExpense.totalInstallments ?? 12) : 12);
      setPaid(isExpensePaid(editingExpense));
      setPaidTouched(true);
      setEditScope('single');
    } else {
      setAmountCents(0);
      setDescription('');
      setCategoryId(categories[0]?.id ?? '');
      setDate(getDefaultDateForMonth(selectedMonthKey));
      setIsFixed(false);
      setHasEndLimit(false);
      setRepeatMonths(12);
      setPaid(true);
      setPaidTouched(false);
      setEditScope('single');
    }

    const timer = window.setTimeout(() => {
      amountInputRef.current?.focus();
    }, 60);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, editingExpense, categories, selectedMonthKey, onClose]);

  if (!open) return null;

  const validRepeatMonths =
    !isFixed || !hasEndLimit || (Number.isFinite(repeatMonths) && repeatMonths >= 2 && repeatMonths <= 120);
  const canSubmit =
    amountCents > 0 && Boolean(categoryId) && Boolean(date) && validRepeatMonths && !submitting;

  const startMonthKey = getMonthKeyFromDate(date);
  const dayOfMonth = getDayFromDate(date);
  const endMonthPreview =
    hasEndLimit && repeatMonths >= 2
      ? formatShortMonthYear(shiftMonthKey(startMonthKey, repeatMonths - 1))
      : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    try {
      const selectedCategory = categories.find((c) => c.id === categoryId);
      await onSave({
        amountCents,
        description: description.trim() || selectedCategory?.name || 'Gasto',
        categoryId,
        date,
        isFixed,
        repeatMonths: isFixed && hasEndLimit ? Math.min(120, Math.max(2, repeatMonths)) : null,
        paid,
        editScope,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!editingExpense || !onDelete || submitting) return;
    setSubmitting(true);
    try {
      await onDelete(editingExpense.id, editScope);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-line-dark dark:bg-surface-dark sm:max-w-lg sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {editingExpense ? 'Editar gasto' : 'Novo gasto'}
            </h2>
            {isEditingRecurring && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-2 py-0.5 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                <Repeat className="h-3 w-3" />
                {editingExpense?.installmentNumber && editingExpense?.totalInstallments
                  ? `${editingExpense.installmentNumber}/${editingExpense.totalInstallments}`
                  : 'Fixo'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-elevated-dark"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-line-dark dark:bg-canvas-dark">
            <label
              htmlFor="expense-amount"
              className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Valor
            </label>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-medium text-zinc-400 dark:text-zinc-500">R$</span>
              <input
                ref={amountInputRef}
                id="expense-amount"
                type="text"
                inputMode="numeric"
                placeholder="0,00"
                value={formatCentsForInput(amountCents)}
                onChange={(e) => setAmountCents(parseCurrencyInputToCents(e.target.value))}
                className="tabular-nums w-full bg-transparent text-3xl font-semibold tracking-tight text-zinc-950 outline-none placeholder:text-zinc-300 dark:text-zinc-50 dark:placeholder:text-zinc-700"
              />
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Categoria
            </span>
            <div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto pr-0.5">
              {categories.map((cat) => {
                const selected = cat.id === categoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition active:scale-[0.98] ${
                      selected
                        ? 'border-blue-500 bg-blue-500/10 text-zinc-950 dark:text-zinc-50'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300 dark:border-line-dark dark:bg-canvas-dark dark:text-zinc-300 dark:hover:bg-elevated-dark'
                    }`}
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
                      style={{ backgroundColor: cat.color }}
                    >
                      <CategoryIcon name={cat.icon} className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate font-medium">{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="expense-description"
                className="mb-1.5 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
              >
                Descrição (opcional)
              </label>
              <input
                id="expense-description"
                type="text"
                maxLength={80}
                placeholder="Ex.: Aluguel, Internet, Café..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm text-zinc-950 outline-none transition focus:border-blue-500 dark:border-line-dark dark:bg-canvas-dark dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="expense-date"
                className="mb-1.5 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
              >
                Data de vencimento
              </label>
              <input
                id="expense-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm text-zinc-950 outline-none transition focus:border-blue-500 dark:border-line-dark dark:bg-canvas-dark dark:text-zinc-100"
              />
            </div>
          </div>

          {/* Payment Status */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Status de pagamento
            </span>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-200/60 p-1 dark:bg-canvas-dark">
              <button
                type="button"
                onClick={() => {
                  setPaid(true);
                  setPaidTouched(true);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                  paid
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-selected-dark dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                <CheckCircle2 className={`h-3.5 w-3.5 ${paid ? 'text-blue-500' : ''}`} />
                Pago
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaid(false);
                  setPaidTouched(true);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                  !paid
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-selected-dark dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                <Clock className={`h-3.5 w-3.5 ${!paid ? 'text-amber-500' : ''}`} />
                A vencer
              </button>
            </div>
          </div>

          {/* Fixed Expense Toggle (Create or Convert non-fixed expense) */}
          {!isEditingRecurring ? (
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50/80 p-3.5 dark:border-line-dark dark:bg-canvas-dark">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
                      isFixed
                        ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                        : 'bg-zinc-200/70 text-zinc-500 dark:bg-elevated-dark dark:text-zinc-400'
                    }`}
                  >
                    <Repeat className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      Gasto fixo mensal
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {isFixed
                        ? `Vence todo dia ${dayOfMonth} automaticamente`
                        : 'Lançar automaticamente nos próximos meses'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isFixed}
                  aria-label="Ativar gasto fixo mensal"
                  onClick={() => {
                    const nextFixed = !isFixed;
                    setIsFixed(nextFixed);
                    if (!paidTouched) {
                      setPaid(!nextFixed);
                    }
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    isFixed ? 'bg-blue-600' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      isFixed ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {isFixed && (
                <div className="mt-3.5 space-y-2.5 border-t border-zinc-200/80 pt-3 dark:border-line-dark">
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-200/60 p-1 dark:bg-surface-dark">
                    <button
                      type="button"
                      onClick={() => setHasEndLimit(false)}
                      className={`rounded-lg py-1.5 text-xs font-medium transition ${
                        !hasEndLimit
                          ? 'bg-white text-zinc-950 shadow-xs dark:bg-selected-dark dark:text-zinc-50'
                          : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                      }`}
                    >
                      Sem prazo
                    </button>
                    <button
                      type="button"
                      onClick={() => setHasEndLimit(true)}
                      className={`rounded-lg py-1.5 text-xs font-medium transition ${
                        hasEndLimit
                          ? 'bg-white text-zinc-950 shadow-xs dark:bg-selected-dark dark:text-zinc-50'
                          : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                      }`}
                    >
                      Por X meses
                    </button>
                  </div>

                  {hasEndLimit && (
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor="repeat-months"
                        className="text-xs font-medium text-zinc-600 dark:text-zinc-300"
                      >
                        Repetir por quantos meses?
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id="repeat-months"
                          type="number"
                          min={2}
                          max={120}
                          value={repeatMonths}
                          onChange={(e) =>
                            setRepeatMonths(
                              e.target.value === '' ? 0 : Number.parseInt(e.target.value, 10),
                            )
                          }
                          className="tabular-nums w-20 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-center text-sm font-semibold text-zinc-950 outline-none focus:border-blue-500 dark:border-line-dark dark:bg-surface-dark dark:text-zinc-100"
                        />
                        <span className="text-xs text-zinc-500 dark:text-zinc-400">meses</span>
                      </div>
                    </div>
                  )}

                  {hasEndLimit && endMonthPreview && (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      De {formatShortMonthYear(startMonthKey)} até {endMonthPreview}
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50/80 p-3.5 dark:border-line-dark dark:bg-canvas-dark">
              <p className="mb-2 text-xs font-medium text-zinc-600 dark:text-zinc-300">
                Aplicar alteração ou exclusão em:
              </p>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-200/60 p-1 dark:bg-surface-dark">
                <button
                  type="button"
                  onClick={() => setEditScope('single')}
                  className={`rounded-lg py-1.5 text-xs font-medium transition ${
                    editScope === 'single'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-selected-dark dark:text-zinc-50'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  Apenas este mês
                </button>
                <button
                  type="button"
                  onClick={() => setEditScope('future')}
                  className={`rounded-lg py-1.5 text-xs font-medium transition ${
                    editScope === 'future'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-selected-dark dark:text-zinc-50'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  Este e próximos
                </button>
              </div>
            </div>
          )}

          <div className="safe-bottom flex items-center gap-2 pt-2">
            {editingExpense && onDelete && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={submitting}
                aria-label="Excluir gasto"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-500 transition hover:bg-rose-500/20 active:scale-95 disabled:opacity-50"
              >
                <Trash2 className="h-5 w-5" />
              </button>
            )}
            <button
              type="submit"
              disabled={!canSubmit}
              className="h-12 flex-1 rounded-2xl bg-blue-600 text-sm font-semibold text-white transition hover:bg-blue-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {editingExpense ? 'Salvar alterações' : 'Adicionar gasto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
