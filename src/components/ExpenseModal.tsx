import { useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { Category, Expense } from '@/domain/types';
import {
  formatCentsForInput,
  getCurrentMonthKey,
  getTodayIsoDate,
  parseCurrencyInputToCents,
} from '@/lib/format';
import { CategoryIcon } from './CategoryIcon';

interface ExpenseModalProps {
  open: boolean;
  categories: Category[];
  selectedMonthKey: string;
  editingExpense: Expense | null;
  onClose: () => void;
  onSave: (data: {
    amountCents: number;
    description: string;
    categoryId: string;
    date: string;
  }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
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
  const [submitting, setSubmitting] = useState(false);
  const amountInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;

    if (editingExpense) {
      setAmountCents(editingExpense.amountCents);
      setDescription(editingExpense.description);
      setCategoryId(editingExpense.categoryId);
      setDate(editingExpense.date);
    } else {
      setAmountCents(0);
      setDescription('');
      setCategoryId(categories[0]?.id ?? '');
      setDate(getDefaultDateForMonth(selectedMonthKey));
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

  const canSubmit = amountCents > 0 && Boolean(categoryId) && Boolean(date) && !submitting;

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
      await onDelete(editingExpense.id);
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
        className="w-full max-w-md rounded-t-3xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 sm:max-w-lg sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {editingExpense ? 'Editar gasto' : 'Novo gasto'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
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
            <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-0.5">
              {categories.map((cat) => {
                const selected = cat.id === categoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition active:scale-[0.98] ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/10 text-zinc-950 dark:text-zinc-50'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700'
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
                placeholder="Ex.: Café, Uber, Mercado..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm text-zinc-950 outline-none transition focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="expense-date"
                className="mb-1.5 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
              >
                Data
              </label>
              <input
                id="expense-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm text-zinc-950 outline-none transition focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>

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
              className="h-12 flex-1 rounded-2xl bg-emerald-500 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {editingExpense ? 'Salvar alterações' : 'Adicionar gasto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
