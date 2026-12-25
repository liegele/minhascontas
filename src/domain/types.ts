export type EntityId = string;

export type SyncStatus = 'local' | 'pending' | 'synced';

export type CategoryIconName =
  | 'zap'
  | 'flame'
  | 'droplets'
  | 'wifi'
  | 'home'
  | 'building-2'
  | 'wrench'
  | 'tv'
  | 'utensils'
  | 'shopping-cart'
  | 'coffee'
  | 'shopping-bag'
  | 'shirt'
  | 'car'
  | 'fuel'
  | 'bus'
  | 'plane'
  | 'heart-pulse'
  | 'pill'
  | 'dumbbell'
  | 'paw-print'
  | 'baby'
  | 'credit-card'
  | 'landmark'
  | 'shield-check'
  | 'smartphone'
  | 'laptop'
  | 'graduation-cap'
  | 'repeat'
  | 'sparkles'
  | 'gift'
  | 'tag';

export interface BaseEntity {
  id: EntityId;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  syncStatus: SyncStatus;
}

export interface Category extends BaseEntity {
  name: string;
  color: string;
  icon: CategoryIconName;
  order: number;
}

export interface RecurringExpense extends BaseEntity {
  /** Stored as integer cents to avoid floating-point rounding issues. */
  amountCents: number;
  description: string;
  categoryId: EntityId;
  /** Day of month (1..31); clamped automatically for shorter months. */
  dayOfMonth: number;
  /** First month this fixed expense applies to (YYYY-MM). */
  startMonthKey: string;
  /** Inclusive end month (YYYY-MM), or null when indefinite. */
  endMonthKey: string | null;
  /** Total repetitions when finite (e.g. 12), or null when indefinite. */
  totalInstallments: number | null;
  active: boolean;
}

export interface Expense extends BaseEntity {
  /** Stored as integer cents to avoid floating-point rounding issues. */
  amountCents: number;
  description: string;
  categoryId: EntityId;
  /** ISO local date (due date / transaction date): YYYY-MM-DD */
  date: string;
  /** Indexed month key for fast monthly queries: YYYY-MM */
  monthKey: string;
  /** Whether this expense represents a fixed/recurring cost. */
  isFixed?: boolean;
  /** Reference to the RecurringExpense rule that generated this entry. */
  recurringId?: EntityId | null;
  /** 1-based installment index when generated from a finite recurring rule. */
  installmentNumber?: number | null;
  /** Total installments when generated from a finite recurring rule. */
  totalInstallments?: number | null;
  /** Whether this expense has been paid. Defaults to true for variable, false for fixed. */
  paid?: boolean;
  /** ISO timestamp when marked as paid, or null if unpaid. */
  paidAt?: string | null;
}

export function isExpensePaid(expense: Pick<Expense, 'paid' | 'isFixed'>): boolean {
  if (typeof expense.paid === 'boolean') return expense.paid;
  return !expense.isFixed;
}

export type RecurringEditScope = 'single' | 'future';

export interface CreateCategoryInput {
  name: string;
  color: string;
  icon: CategoryIconName;
}

export interface UpdateCategoryInput {
  name?: string;
  color?: string;
  icon?: CategoryIconName;
  order?: number;
}

export interface CreateExpenseInput {
  amountCents: number;
  description: string;
  categoryId: EntityId;
  date: string;
  isFixed?: boolean;
  recurringId?: EntityId | null;
  installmentNumber?: number | null;
  totalInstallments?: number | null;
  paid?: boolean;
}

export interface UpdateExpenseInput {
  amountCents?: number;
  description?: string;
  categoryId?: EntityId;
  date?: string;
  isFixed?: boolean;
  recurringId?: EntityId | null;
  installmentNumber?: number | null;
  totalInstallments?: number | null;
  paid?: boolean;
}

export interface CreateRecurringExpenseInput {
  amountCents: number;
  description: string;
  categoryId: EntityId;
  date: string;
  /** Optional finite number of months (>= 2); null/undefined for indefinite. */
  repeatMonths?: number | null;
  paid?: boolean;
}
