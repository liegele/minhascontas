import Dexie, { type EntityTable } from 'dexie';
import type { Category, Expense, RecurringExpense } from '@/domain/types';

export class MinhasContasDB extends Dexie {
  categories!: EntityTable<Category, 'id'>;
  expenses!: EntityTable<Expense, 'id'>;
  recurringExpenses!: EntityTable<RecurringExpense, 'id'>;

  constructor() {
    super('minhascontas-db');

    this.version(1).stores({
      categories: 'id, order, deletedAt, syncStatus',
      expenses: 'id, monthKey, date, categoryId, deletedAt, syncStatus',
    });

    this.version(2).stores({
      categories: 'id, order, deletedAt, syncStatus',
      expenses:
        'id, monthKey, date, categoryId, recurringId, [recurringId+monthKey], deletedAt, syncStatus',
      recurringExpenses: 'id, startMonthKey, active, deletedAt, syncStatus',
    });
  }
}

export const db = new MinhasContasDB();
