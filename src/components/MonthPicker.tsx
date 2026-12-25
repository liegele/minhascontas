import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthLabel, getCurrentMonthKey, shiftMonthKey } from '@/lib/format';

interface MonthPickerProps {
  monthKey: string;
  onChange: (nextMonthKey: string) => void;
  compact?: boolean;
}

export function MonthPicker({ monthKey, onChange, compact = false }: MonthPickerProps) {
  const currentMonth = getCurrentMonthKey();
  const isCurrent = monthKey === currentMonth;

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-2xl border border-zinc-200/80 bg-white/80 backdrop-blur-sm dark:border-line-dark dark:bg-surface-dark ${
        compact ? 'px-1.5 py-1 min-w-56' : 'px-2 py-1.5'
      }`}
    >
      <button
        type="button"
        onClick={() => onChange(shiftMonthKey(monthKey, -1))}
        aria-label="Mês anterior"
        className={`flex items-center justify-center rounded-xl text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 active:scale-95 dark:text-zinc-400 dark:hover:bg-elevated-dark dark:hover:text-zinc-100 ${
          compact ? 'h-8 w-8' : 'h-9 w-9'
        }`}
      >
        <ChevronLeft className="h-4 w-4 sm:h-5 sm:w-5" />
      </button>

      <div className="flex flex-col items-center px-1">
        <span className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
          {formatMonthLabel(monthKey)}
        </span>
        {!isCurrent && (
          <button
            type="button"
            onClick={() => onChange(currentMonth)}
            className="text-[11px] font-medium text-blue-600 transition hover:underline dark:text-blue-400"
          >
            Voltar ao atual
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => onChange(shiftMonthKey(monthKey, 1))}
        aria-label="Próximo mês"
        className={`flex items-center justify-center rounded-xl text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 active:scale-95 dark:text-zinc-400 dark:hover:bg-elevated-dark dark:hover:text-zinc-100 ${
          compact ? 'h-8 w-8' : 'h-9 w-9'
        }`}
      >
        <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" />
      </button>
    </div>
  );
}
