import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { CATEGORY_COLORS } from '@/data';
import type { Category, CategoryIconName } from '@/domain/types';
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from './CategoryIcon';

interface CategoryModalProps {
  open: boolean;
  editingCategory: Category | null;
  onClose: () => void;
  onSave: (data: { name: string; color: string; icon: CategoryIconName }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function CategoryModal({
  open,
  editingCategory,
  onClose,
  onSave,
  onDelete,
}: CategoryModalProps) {
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(CATEGORY_COLORS[0]);
  const [icon, setIcon] = useState<CategoryIconName>('tag');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (editingCategory) {
      setName(editingCategory.name);
      setColor(editingCategory.color);
      setIcon(editingCategory.icon);
    } else {
      setName('');
      setColor(CATEGORY_COLORS[0]);
      setIcon('tag');
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, editingCategory, onClose]);

  if (!open) return null;

  const canSubmit = name.trim().length > 0 && !submitting;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    try {
      await onSave({ name: name.trim(), color, icon });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!editingCategory || !onDelete || submitting) return;
    setSubmitting(true);
    try {
      await onDelete(editingCategory.id);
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
        className="w-full max-w-md rounded-t-3xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-line-dark dark:bg-surface-dark sm:max-w-lg sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {editingCategory ? 'Editar categoria' : 'Nova categoria'}
          </h2>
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
          <div className="flex items-center gap-3">
            <span
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
              style={{ backgroundColor: color }}
            >
              <CategoryIcon name={icon} className="h-5 w-5" />
            </span>
            <input
              type="text"
              maxLength={32}
              autoFocus
              placeholder="Nome da categoria"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-12 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 text-sm font-medium text-zinc-950 outline-none transition focus:border-blue-500 dark:border-line-dark dark:bg-canvas-dark dark:text-zinc-100"
            />
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Cor
            </span>
            <div className="flex flex-wrap gap-2.5">
              {CATEGORY_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  aria-label={`Cor ${swatch}`}
                  className={`h-8 w-8 rounded-full transition active:scale-95 ${
                    color === swatch
                      ? 'ring-2 ring-zinc-500 ring-offset-2 ring-offset-white dark:ring-zinc-400 dark:ring-offset-surface-dark'
                      : ''
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Ícone
            </span>
            <div className="grid grid-cols-6 gap-2">
              {CATEGORY_ICON_OPTIONS.map((option) => (
                <button
                  key={option.name}
                  type="button"
                  onClick={() => setIcon(option.name)}
                  title={option.label}
                  className={`flex h-11 items-center justify-center rounded-xl border transition active:scale-95 ${
                    icon === option.name
                      ? 'border-blue-500 bg-blue-500/15 text-blue-600 dark:text-blue-400'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 dark:border-line-dark dark:bg-canvas-dark dark:text-zinc-400 dark:hover:bg-elevated-dark'
                  }`}
                >
                  <CategoryIcon name={option.name} className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>

          <div className="safe-bottom flex items-center gap-2 pt-2">
            {editingCategory && onDelete && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={submitting}
                aria-label="Excluir categoria"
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
              {editingCategory ? 'Salvar categoria' : 'Criar categoria'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
