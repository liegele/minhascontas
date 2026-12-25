import type {
  CategoryRepository,
  ExpenseRepository,
  StorageProvider,
} from '@/domain/repositories';
import type {
  BackupPayload,
  Category,
  CreateCategoryInput,
  CreateExpenseInput,
  EntityId,
  Expense,
  UpdateCategoryInput,
  UpdateExpenseInput,
} from '@/domain/types';
import { getMonthKeyFromDate } from '@/lib/format';
import { createEntityId } from '@/lib/id';
import { db } from './db';
import { DEFAULT_CATEGORIES } from './seed';

class IndexedDBCategoryRepository implements CategoryRepository {
  async list(): Promise<Category[]> {
    const items = await db.categories.orderBy('order').toArray();
    return items.filter((item) => item.deletedAt === null);
  }

  async getById(id: EntityId): Promise<Category | undefined> {
    const item = await db.categories.get(id);
    return item && item.deletedAt === null ? item : undefined;
  }

  async create(input: CreateCategoryInput): Promise<Category> {
    const now = new Date().toISOString();
    const count = await db.categories.count();
    const category: Category = {
      id: createEntityId(),
      name: input.name.trim(),
      color: input.color,
      icon: input.icon,
      order: count,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'local',
    };
    await db.categories.add(category);
    return category;
  }

  async update(id: EntityId, input: UpdateCategoryInput): Promise<Category | undefined> {
    const existing = await db.categories.get(id);
    if (!existing || existing.deletedAt !== null) return undefined;

    const updated: Category = {
      ...existing,
      ...input,
      name: input.name !== undefined ? input.name.trim() : existing.name,
      updatedAt: new Date().toISOString(),
      syncStatus: existing.syncStatus === 'synced' ? 'pending' : existing.syncStatus,
    };
    await db.categories.put(updated);
    return updated;
  }

  async softDelete(id: EntityId): Promise<void> {
    const existing = await db.categories.get(id);
    if (!existing || existing.deletedAt !== null) return;

    const now = new Date().toISOString();
    await db.categories.put({
      ...existing,
      deletedAt: now,
      updatedAt: now,
      syncStatus: existing.syncStatus === 'synced' ? 'pending' : existing.syncStatus,
    });
  }

  async ensureDefaultCategories(): Promise<void> {
    const count = await db.categories.count();
    if (count > 0) return;

    const now = new Date().toISOString();
    const items: Category[] = DEFAULT_CATEGORIES.map((seed, index) => ({
      id: createEntityId(),
      name: seed.name,
      color: seed.color,
      icon: seed.icon,
      order: index,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'local',
    }));

    await db.categories.bulkAdd(items);
  }
}

class IndexedDBExpenseRepository implements ExpenseRepository {
  async listByMonth(monthKey: string): Promise<Expense[]> {
    const items = await db.expenses.where('monthKey').equals(monthKey).toArray();
    return items
      .filter((item) => item.deletedAt === null)
      .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)));
  }

  async listByMonthRange(startMonthKey: string, endMonthKey: string): Promise<Expense[]> {
    const items = await db.expenses
      .where('monthKey')
      .between(startMonthKey, endMonthKey, true, true)
      .toArray();
    return items.filter((item) => item.deletedAt === null);
  }

  async listAll(): Promise<Expense[]> {
    const items = await db.expenses.toArray();
    return items.filter((item) => item.deletedAt === null);
  }

  async create(input: CreateExpenseInput): Promise<Expense> {
    const now = new Date().toISOString();
    const expense: Expense = {
      id: createEntityId(),
      amountCents: Math.max(0, Math.round(input.amountCents)),
      description: input.description.trim(),
      categoryId: input.categoryId,
      date: input.date,
      monthKey: getMonthKeyFromDate(input.date),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'local',
    };
    await db.expenses.add(expense);
    return expense;
  }

  async update(id: EntityId, input: UpdateExpenseInput): Promise<Expense | undefined> {
    const existing = await db.expenses.get(id);
    if (!existing || existing.deletedAt !== null) return undefined;

    const nextDate = input.date ?? existing.date;
    const updated: Expense = {
      ...existing,
      ...input,
      amountCents:
        input.amountCents !== undefined
          ? Math.max(0, Math.round(input.amountCents))
          : existing.amountCents,
      description:
        input.description !== undefined ? input.description.trim() : existing.description,
      date: nextDate,
      monthKey: getMonthKeyFromDate(nextDate),
      updatedAt: new Date().toISOString(),
      syncStatus: existing.syncStatus === 'synced' ? 'pending' : existing.syncStatus,
    };
    await db.expenses.put(updated);
    return updated;
  }

  async softDelete(id: EntityId): Promise<void> {
    const existing = await db.expenses.get(id);
    if (!existing || existing.deletedAt !== null) return;

    const now = new Date().toISOString();
    await db.expenses.put({
      ...existing,
      deletedAt: now,
      updatedAt: now,
      syncStatus: existing.syncStatus === 'synced' ? 'pending' : existing.syncStatus,
    });
  }
}

export class IndexedDBStorageProvider implements StorageProvider {
  readonly name = 'indexeddb' as const;
  readonly categories: CategoryRepository = new IndexedDBCategoryRepository();
  readonly expenses: ExpenseRepository = new IndexedDBExpenseRepository();

  async exportBackup(): Promise<BackupPayload> {
    const [categories, expenses] = await Promise.all([
      db.categories.toArray(),
      db.expenses.toArray(),
    ]);
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      categories,
      expenses,
    };
  }

  async importBackup(
    payload: BackupPayload,
  ): Promise<{ categories: number; expenses: number }> {
    if (payload.version !== 1 || !Array.isArray(payload.categories) || !Array.isArray(payload.expenses)) {
      throw new Error('Formato de backup inválido.');
    }

    await db.transaction('rw', db.categories, db.expenses, async () => {
      await db.categories.bulkPut(payload.categories);
      await db.expenses.bulkPut(payload.expenses);
    });

    return {
      categories: payload.categories.length,
      expenses: payload.expenses.length,
    };
  }
}
