import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthLabel, getCurrentMonthKey, shiftMonthKey } from '@/lib/format';

interface MonthPickerProps {
  monthKey: string;
  onChange: (nextMonthKey: string) => void;
}

export function MonthPicker({ monthKey, onChange }: MonthPickerProps) {
  const currentMonth = getCurrentMonthKey();
  const isCurrent = monthKey === currentMonth;

  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-200/80 bg-white/80 px-2 py-1.5 backdrop-blur-sm dark:border-zinc-800/80 dark:bg-zinc-900/70">
      <button
        type="button"
        onClick={() => onChange(shiftMonthKey(monthKey, -1))}
        aria-label="Mês anterior"
        className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 active:scale-95 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      <div className="flex flex-col items-center">
        <span className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          {formatMonthLabel(monthKey)}
        </span>
        {!isCurrent && (
          <button
            type="button"
            onClick={() => onChange(currentMonth)}
            className="text-[11px] font-medium text-emerald-600 transition hover:underline dark:text-emerald-400"
          >
            Voltar para o mês atual
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => onChange(shiftMonthKey(monthKey, 1))}
        aria-label="Próximo mês"
        className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 active:scale-95 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
}
