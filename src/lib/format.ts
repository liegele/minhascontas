const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const compactCurrencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

export function formatCurrency(amountCents: number): string {
  return currencyFormatter.format(amountCents / 100);
}

export function formatCompactCurrency(amountCents: number): string {
  return compactCurrencyFormatter.format(amountCents / 100);
}

export function parseCurrencyInputToCents(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  return Number.parseInt(digits, 10);
}

export function formatCentsForInput(amountCents: number): string {
  if (amountCents <= 0) return '';
  return (amountCents / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthKeyFromDate(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function getDayFromDate(isoDate: string): number {
  const parsed = Number.parseInt(isoDate.slice(8, 10), 10);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 31 ? parsed : 1;
}

export function clampDayToMonth(monthKey: string, dayOfMonth: number): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const lastDay = new Date(year, month, 0).getDate();
  const clampedDay = Math.min(Math.max(1, dayOfMonth), lastDay);
  return `${monthKey}-${String(clampedDay).padStart(2, '0')}`;
}

export function monthKeyDiff(startMonthKey: string, targetMonthKey: string): number {
  const [sy, sm] = startMonthKey.split('-').map(Number);
  const [ty, tm] = targetMonthKey.split('-').map(Number);
  return (ty - sy) * 12 + (tm - sm);
}

export function getCurrentMonthKey(): string {
  return getMonthKeyFromDate(getTodayIsoDate());
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const date = new Date(Number(yearStr), Number(monthStr) - 1 + deltaMonths, 1);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getLastNMonthKeys(endMonthKey: string, count: number): string[] {
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    keys.push(shiftMonthKey(endMonthKey, -i));
  }
  return keys;
}

export function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const date = new Date(Number(yearStr), Number(monthStr) - 1, 1);
  const label = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatShortMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const date = new Date(Number(yearStr), Number(monthStr) - 1, 1);
  const label = new Intl.DateTimeFormat('pt-BR', {
    month: 'short',
  })
    .format(date)
    .replace('.', '');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatShortMonthYear(monthKey: string): string {
  const [yearStr] = monthKey.split('-');
  return `${formatShortMonthLabel(monthKey)} ${yearStr}`;
}

export function formatDayLabel(isoDate: string): string {
  const [yearStr, monthStr, dayStr] = isoDate.split('-');
  const date = new Date(Number(yearStr), Number(monthStr) - 1, Number(dayStr));
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
  })
    .format(date)
    .replace('.', '');
}

/**
 * Difference in calendar days between two YYYY-MM-DD local dates (target - base).
 * Negative = overdue, 0 = today, positive = days remaining.
 */
export function diffIsoDays(baseIsoDate: string, targetIsoDate: string): number {
  const [by, bm, bd] = baseIsoDate.split('-').map(Number);
  const [ty, tm, td] = targetIsoDate.split('-').map(Number);
  const baseUtc = Date.UTC(by, bm - 1, bd);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((targetUtc - baseUtc) / 86_400_000);
}
