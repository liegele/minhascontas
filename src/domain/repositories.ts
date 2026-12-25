import type {
  BackupPayload,
  Category,
  CreateCategoryInput,
  CreateExpenseInput,
  CreateRecurringExpenseInput,
  EntityId,
  Expense,
  RecurringEditScope,
  RecurringExpense,
  UpdateCategoryInput,
  UpdateExpenseInput,
} from './types';

export interface CategoryRepository {
  list(): Promise<Category[]>;
  getById(id: EntityId): Promise<Category | undefined>;
  create(input: CreateCategoryInput): Promise<Category>;
  update(id: EntityId, input: UpdateCategoryInput): Promise<Category | undefined>;
  softDelete(id: EntityId): Promise<void>;
  ensureDefaultCategories(): Promise<void>;
}

export interface ExpenseRepository {
  listByMonth(monthKey: string): Promise<Expense[]>;
  listByMonthRange(startMonthKey: string, endMonthKey: string): Promise<Expense[]>;
  listAll(): Promise<Expense[]>;
  create(input: CreateExpenseInput): Promise<Expense>;
  update(id: EntityId, input: UpdateExpenseInput): Promise<Expense | undefined>;
  softDelete(id: EntityId): Promise<void>;
}

export interface RecurringExpenseRepository {
  list(): Promise<RecurringExpense[]>;
  getById(id: EntityId): Promise<RecurringExpense | undefined>;
  /** Creates a recurring rule and materializes its initial month entry. */
  create(input: CreateRecurringExpenseInput): Promise<{
    rule: RecurringExpense;
    initialExpense: Expense;
  }>;
  /** Converts an existing non-fixed expense into a recurring fixed expense. */
  convertExpenseToRecurring(
    expenseId: EntityId,
    input: CreateRecurringExpenseInput,
  ): Promise<RecurringExpense | undefined>;
  /** Updates a fixed expense instance and optionally its rule + future instances. */
  updateInstance(
    expenseId: EntityId,
    input: UpdateExpenseInput & { repeatMonths?: number | null },
    scope: RecurringEditScope,
  ): Promise<void>;
  /** Deletes a fixed expense instance and optionally stops the rule from this month onward. */
  deleteInstance(expenseId: EntityId, scope: RecurringEditScope): Promise<void>;
  /** Auto-generates missing fixed expense instances for the provided month keys. */
  materializeForMonths(monthKeys: string[]): Promise<number>;
}

/**
 * Storage abstraction decoupled from UI components.
 * Phase 1 uses IndexedDB (Dexie); Phase 2/3 can plug in Appwrite or hybrid sync.
 */
export interface StorageProvider {
  readonly name: 'indexeddb' | 'appwrite';
  readonly categories: CategoryRepository;
  readonly expenses: ExpenseRepository;
  readonly recurring: RecurringExpenseRepository;
  exportBackup(): Promise<BackupPayload>;
  importBackup(
    payload: BackupPayload,
  ): Promise<{ categories: number; expenses: number; recurringExpenses: number }>;
}
