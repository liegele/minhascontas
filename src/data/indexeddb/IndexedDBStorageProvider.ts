import type {
  CategoryRepository,
  ExpenseRepository,
  RecurringExpenseRepository,
  StorageProvider,
} from '@/domain/repositories';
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
} from '@/domain/types';
import {
  clampDayToMonth,
  getDayFromDate,
  getMonthKeyFromDate,
  monthKeyDiff,
  shiftMonthKey,
} from '@/lib/format';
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
      .sort((a, b) =>
        b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt),
      );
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
    const paid = input.paid ?? !(input.isFixed ?? false);
    const expense: Expense = {
      id: createEntityId(),
      amountCents: Math.max(0, Math.round(input.amountCents)),
      description: input.description.trim(),
      categoryId: input.categoryId,
      date: input.date,
      monthKey: getMonthKeyFromDate(input.date),
      isFixed: input.isFixed ?? false,
      recurringId: input.recurringId ?? null,
      installmentNumber: input.installmentNumber ?? null,
      totalInstallments: input.totalInstallments ?? null,
      paid,
      paidAt: paid ? now : null,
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

    const now = new Date().toISOString();
    const nextDate = input.date ?? existing.date;
    const nextPaid = input.paid !== undefined ? input.paid : existing.paid;
    const nextPaidAt =
      input.paid !== undefined
        ? input.paid
          ? existing.paidAt ?? now
          : null
        : existing.paidAt ?? null;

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
      paid: nextPaid,
      paidAt: nextPaidAt,
      updatedAt: now,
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

function normalizeRepeatMonths(repeatMonths?: number | null): number | null {
  if (repeatMonths === null || repeatMonths === undefined) return null;
  const rounded = Math.round(repeatMonths);
  if (!Number.isFinite(rounded) || rounded < 2) return null;
  return Math.min(120, rounded);
}

class IndexedDBRecurringExpenseRepository implements RecurringExpenseRepository {
  private materializeQueue: Promise<number> = Promise.resolve(0);

  async list(): Promise<RecurringExpense[]> {
    const items = await db.recurringExpenses.toArray();
    return items.filter((item) => item.deletedAt === null && item.active);
  }

  async getById(id: EntityId): Promise<RecurringExpense | undefined> {
    const item = await db.recurringExpenses.get(id);
    return item && item.deletedAt === null ? item : undefined;
  }

  async create(input: CreateRecurringExpenseInput): Promise<{
    rule: RecurringExpense;
    initialExpense: Expense;
  }> {
    const now = new Date().toISOString();
    const startMonthKey = getMonthKeyFromDate(input.date);
    const dayOfMonth = getDayFromDate(input.date);
    const totalInstallments = normalizeRepeatMonths(input.repeatMonths);
    const endMonthKey =
      totalInstallments !== null ? shiftMonthKey(startMonthKey, totalInstallments - 1) : null;

    const rule: RecurringExpense = {
      id: createEntityId(),
      amountCents: Math.max(0, Math.round(input.amountCents)),
      description: input.description.trim(),
      categoryId: input.categoryId,
      dayOfMonth,
      startMonthKey,
      endMonthKey,
      totalInstallments,
      active: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'local',
    };

    const initialPaid = input.paid ?? false;
    const initialExpense: Expense = {
      id: createEntityId(),
      amountCents: rule.amountCents,
      description: rule.description,
      categoryId: rule.categoryId,
      date: input.date,
      monthKey: startMonthKey,
      isFixed: true,
      recurringId: rule.id,
      installmentNumber: totalInstallments !== null ? 1 : null,
      totalInstallments,
      paid: initialPaid,
      paidAt: initialPaid ? now : null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'local',
    };

    await db.transaction('rw', db.recurringExpenses, db.expenses, async () => {
      await db.recurringExpenses.add(rule);
      await db.expenses.add(initialExpense);
    });

    return { rule, initialExpense };
  }

  async convertExpenseToRecurring(
    expenseId: EntityId,
    input: CreateRecurringExpenseInput,
  ): Promise<RecurringExpense | undefined> {
    const existing = await db.expenses.get(expenseId);
    if (!existing || existing.deletedAt !== null) return undefined;

    const now = new Date().toISOString();
    const startMonthKey = getMonthKeyFromDate(input.date);
    const dayOfMonth = getDayFromDate(input.date);
    const totalInstallments = normalizeRepeatMonths(input.repeatMonths);
    const endMonthKey =
      totalInstallments !== null ? shiftMonthKey(startMonthKey, totalInstallments - 1) : null;

    const rule: RecurringExpense = {
      id: createEntityId(),
      amountCents: Math.max(0, Math.round(input.amountCents)),
      description: input.description.trim(),
      categoryId: input.categoryId,
      dayOfMonth,
      startMonthKey,
      endMonthKey,
      totalInstallments,
      active: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'local',
    };

    const nextPaid = input.paid !== undefined ? input.paid : existing.paid ?? false;
    const updatedExpense: Expense = {
      ...existing,
      amountCents: rule.amountCents,
      description: rule.description,
      categoryId: rule.categoryId,
      date: input.date,
      monthKey: startMonthKey,
      isFixed: true,
      recurringId: rule.id,
      installmentNumber: totalInstallments !== null ? 1 : null,
      totalInstallments,
      paid: nextPaid,
      paidAt: nextPaid ? existing.paidAt ?? now : null,
      updatedAt: now,
      syncStatus: existing.syncStatus === 'synced' ? 'pending' : existing.syncStatus,
    };

    await db.transaction('rw', db.recurringExpenses, db.expenses, async () => {
      await db.recurringExpenses.add(rule);
      await db.expenses.put(updatedExpense);
    });

    return rule;
  }

  async updateInstance(
    expenseId: EntityId,
    input: UpdateExpenseInput & { repeatMonths?: number | null },
    scope: RecurringEditScope,
  ): Promise<void> {
    const existing = await db.expenses.get(expenseId);
    if (!existing || existing.deletedAt !== null) return;

    const now = new Date().toISOString();
    const nextDate = input.date ?? existing.date;
    const nextAmountCents =
      input.amountCents !== undefined
        ? Math.max(0, Math.round(input.amountCents))
        : existing.amountCents;
    const nextDescription =
      input.description !== undefined ? input.description.trim() : existing.description;
    const nextCategoryId = input.categoryId ?? existing.categoryId;

    const nextPaid = input.paid !== undefined ? input.paid : existing.paid;
    const nextPaidAt =
      input.paid !== undefined
        ? input.paid
          ? existing.paidAt ?? now
          : null
        : existing.paidAt ?? null;

    if (scope === 'single' || !existing.recurringId) {
      await db.expenses.put({
        ...existing,
        amountCents: nextAmountCents,
        description: nextDescription,
        categoryId: nextCategoryId,
        date: nextDate,
        monthKey: getMonthKeyFromDate(nextDate),
        paid: nextPaid,
        paidAt: nextPaidAt,
        updatedAt: now,
        syncStatus: existing.syncStatus === 'synced' ? 'pending' : existing.syncStatus,
      });
      return;
    }

    const recurringId = existing.recurringId;

    await db.transaction('rw', db.recurringExpenses, db.expenses, async () => {
      const rule = await db.recurringExpenses.get(recurringId);
      const nextDayOfMonth = getDayFromDate(nextDate);

      let nextTotalInstallments = rule?.totalInstallments ?? existing.totalInstallments ?? null;
      let nextEndMonthKey = rule?.endMonthKey ?? null;

      if (rule && input.repeatMonths !== undefined) {
        nextTotalInstallments = normalizeRepeatMonths(input.repeatMonths);
        nextEndMonthKey =
          nextTotalInstallments !== null
            ? shiftMonthKey(rule.startMonthKey, nextTotalInstallments - 1)
            : null;
      }

      if (rule && rule.deletedAt === null) {
        await db.recurringExpenses.put({
          ...rule,
          amountCents: nextAmountCents,
          description: nextDescription,
          categoryId: nextCategoryId,
          dayOfMonth: nextDayOfMonth,
          totalInstallments: nextTotalInstallments,
          endMonthKey: nextEndMonthKey,
          updatedAt: now,
          syncStatus: rule.syncStatus === 'synced' ? 'pending' : rule.syncStatus,
        });
      }

      const nextMonthKey = getMonthKeyFromDate(nextDate);
      const installmentNumber =
        rule && nextTotalInstallments !== null
          ? monthKeyDiff(rule.startMonthKey, nextMonthKey) + 1
          : null;

      await db.expenses.put({
        ...existing,
        amountCents: nextAmountCents,
        description: nextDescription,
        categoryId: nextCategoryId,
        date: nextDate,
        monthKey: nextMonthKey,
        installmentNumber,
        totalInstallments: nextTotalInstallments,
        paid: nextPaid,
        paidAt: nextPaidAt,
        updatedAt: now,
        syncStatus: existing.syncStatus === 'synced' ? 'pending' : existing.syncStatus,
      });

      const siblings = await db.expenses.where('recurringId').equals(recurringId).toArray();
      const toUpdate: Expense[] = [];

      for (const sibling of siblings) {
        if (sibling.id === existing.id || sibling.deletedAt !== null) continue;
        if (sibling.monthKey <= existing.monthKey) continue;

        if (nextEndMonthKey !== null && sibling.monthKey > nextEndMonthKey) {
          toUpdate.push({
            ...sibling,
            deletedAt: now,
            updatedAt: now,
            syncStatus: sibling.syncStatus === 'synced' ? 'pending' : sibling.syncStatus,
          });
          continue;
        }

        const siblingInstallment =
          rule && nextTotalInstallments !== null
            ? monthKeyDiff(rule.startMonthKey, sibling.monthKey) + 1
            : null;

        toUpdate.push({
          ...sibling,
          amountCents: nextAmountCents,
          description: nextDescription,
          categoryId: nextCategoryId,
          date: clampDayToMonth(sibling.monthKey, nextDayOfMonth),
          installmentNumber: siblingInstallment,
          totalInstallments: nextTotalInstallments,
          updatedAt: now,
          syncStatus: sibling.syncStatus === 'synced' ? 'pending' : sibling.syncStatus,
        });
      }

      if (toUpdate.length > 0) {
        await db.expenses.bulkPut(toUpdate);
      }
    });
  }

  async deleteInstance(expenseId: EntityId, scope: RecurringEditScope): Promise<void> {
    const existing = await db.expenses.get(expenseId);
    if (!existing || existing.deletedAt !== null) return;

    const now = new Date().toISOString();

    if (scope === 'single' || !existing.recurringId) {
      await db.expenses.put({
        ...existing,
        deletedAt: now,
        updatedAt: now,
        syncStatus: existing.syncStatus === 'synced' ? 'pending' : existing.syncStatus,
      });
      return;
    }

    const recurringId = existing.recurringId;

    await db.transaction('rw', db.recurringExpenses, db.expenses, async () => {
      const rule = await db.recurringExpenses.get(recurringId);
      if (rule && rule.deletedAt === null) {
        if (existing.monthKey <= rule.startMonthKey) {
          await db.recurringExpenses.put({
            ...rule,
            active: false,
            deletedAt: now,
            updatedAt: now,
            syncStatus: rule.syncStatus === 'synced' ? 'pending' : rule.syncStatus,
          });
        } else {
          const prevMonth = shiftMonthKey(existing.monthKey, -1);
          const remainingCount = monthKeyDiff(rule.startMonthKey, prevMonth) + 1;
          await db.recurringExpenses.put({
            ...rule,
            endMonthKey: prevMonth,
            totalInstallments:
              rule.totalInstallments !== null ? Math.max(1, remainingCount) : null,
            updatedAt: now,
            syncStatus: rule.syncStatus === 'synced' ? 'pending' : rule.syncStatus,
          });
        }
      }

      const siblings = await db.expenses.where('recurringId').equals(recurringId).toArray();
      const toDelete: Expense[] = [];

      for (const sibling of siblings) {
        if (sibling.deletedAt !== null) continue;
        if (sibling.monthKey >= existing.monthKey) {
          toDelete.push({
            ...sibling,
            deletedAt: now,
            updatedAt: now,
            syncStatus: sibling.syncStatus === 'synced' ? 'pending' : sibling.syncStatus,
          });
        }
      }

      if (toDelete.length > 0) {
        await db.expenses.bulkPut(toDelete);
      }
    });
  }

  async materializeForMonths(monthKeys: string[]): Promise<number> {
    const uniqueMonths = Array.from(new Set(monthKeys)).sort();
    if (uniqueMonths.length === 0) return 0;

    const run = async (): Promise<number> => {
      let createdCount = 0;

      await db.transaction('rw', db.recurringExpenses, db.expenses, async () => {
        const allRules = await db.recurringExpenses.toArray();
        const activeRules = allRules.filter((r) => r.deletedAt === null && r.active);
        if (activeRules.length === 0) return;

        const toCreate: Expense[] = [];
        const now = new Date().toISOString();

        for (const monthKey of uniqueMonths) {
          const eligibleRules = activeRules.filter(
            (rule) =>
              rule.startMonthKey <= monthKey &&
              (rule.endMonthKey === null || monthKey <= rule.endMonthKey),
          );
          if (eligibleRules.length === 0) continue;

          // Include soft-deleted records so explicitly deleted months stay deleted.
          const existingInMonth = await db.expenses
            .where('monthKey')
            .equals(monthKey)
            .toArray();
          const existingRuleIds = new Set(
            existingInMonth
              .map((exp) => exp.recurringId)
              .filter((id): id is string => Boolean(id)),
          );

          for (const rule of eligibleRules) {
            if (existingRuleIds.has(rule.id)) continue;

            const installmentNumber =
              rule.totalInstallments !== null
                ? monthKeyDiff(rule.startMonthKey, monthKey) + 1
                : null;

            toCreate.push({
              id: createEntityId(),
              amountCents: rule.amountCents,
              description: rule.description,
              categoryId: rule.categoryId,
              date: clampDayToMonth(monthKey, rule.dayOfMonth),
              monthKey,
              isFixed: true,
              recurringId: rule.id,
              installmentNumber,
              totalInstallments: rule.totalInstallments,
              paid: false,
              paidAt: null,
              createdAt: now,
              updatedAt: now,
              deletedAt: null,
              syncStatus: 'local',
            });
          }
        }

        if (toCreate.length > 0) {
          await db.expenses.bulkAdd(toCreate);
          createdCount = toCreate.length;
        }
      });

      return createdCount;
    };

    const next = this.materializeQueue.then(run, run);
    this.materializeQueue = next.catch(() => 0);
    return next;
  }
}

export class IndexedDBStorageProvider implements StorageProvider {
  readonly name = 'indexeddb' as const;
  readonly categories: CategoryRepository = new IndexedDBCategoryRepository();
  readonly expenses: ExpenseRepository = new IndexedDBExpenseRepository();
  readonly recurring: RecurringExpenseRepository = new IndexedDBRecurringExpenseRepository();

  async exportBackup(): Promise<BackupPayload> {
    const [categories, expenses, recurringExpenses] = await Promise.all([
      db.categories.toArray(),
      db.expenses.toArray(),
      db.recurringExpenses.toArray(),
    ]);
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      categories,
      expenses,
      recurringExpenses,
    };
  }

  async importBackup(
    payload: BackupPayload,
  ): Promise<{ categories: number; expenses: number; recurringExpenses: number }> {
    if (
      (payload.version !== 1 && payload.version !== 2) ||
      !Array.isArray(payload.categories) ||
      !Array.isArray(payload.expenses)
    ) {
      throw new Error('Formato de backup inválido.');
    }

    const recurringList = Array.isArray(payload.recurringExpenses)
      ? payload.recurringExpenses
      : [];

    await db.transaction('rw', db.categories, db.expenses, db.recurringExpenses, async () => {
      await db.categories.bulkPut(payload.categories);
      await db.expenses.bulkPut(payload.expenses);
      if (recurringList.length > 0) {
        await db.recurringExpenses.bulkPut(recurringList);
      }
    });

    return {
      categories: payload.categories.length,
      expenses: payload.expenses.length,
      recurringExpenses: recurringList.length,
    };
  }
}
