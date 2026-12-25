import Dexie, { type EntityTable } from 'dexie';
import type { Category, Expense } from '@/domain/types';

export class MinhasContasDB extends Dexie {
  categories!: EntityTable<Category, 'id'>;
  expenses!: EntityTable<Expense, 'id'>;

  constructor() {
    super('minhascontas-db');

    this.version(1).stores({
      categories: 'id, order, deletedAt, syncStatus',
      expenses: 'id, monthKey, date, categoryId, deletedAt, syncStatus',
    });
  }
}

export const db = new MinhasContasDB();
