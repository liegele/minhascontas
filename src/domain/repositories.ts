import type {
  BackupPayload,
  Category,
  CreateCategoryInput,
  CreateExpenseInput,
  EntityId,
  Expense,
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

/**
 * Storage abstraction decoupled from UI components.
 * Phase 1 uses IndexedDB (Dexie); Phase 2/3 can plug in Appwrite or hybrid sync.
 */
export interface StorageProvider {
  readonly name: 'indexeddb' | 'appwrite';
  readonly categories: CategoryRepository;
  readonly expenses: ExpenseRepository;
  exportBackup(): Promise<BackupPayload>;
  importBackup(payload: BackupPayload): Promise<{ categories: number; expenses: number }>;
}
