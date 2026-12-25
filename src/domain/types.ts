export type EntityId = string;

export type SyncStatus = 'local' | 'pending' | 'synced';

export type CategoryIconName =
  | 'utensils'
  | 'home'
  | 'car'
  | 'shopping-cart'
  | 'heart-pulse'
  | 'sparkles'
  | 'repeat'
  | 'graduation-cap'
  | 'shirt'
  | 'plane'
  | 'smartphone'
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

export interface Expense extends BaseEntity {
  /** Stored as integer cents to avoid floating-point rounding issues. */
  amountCents: number;
  description: string;
  categoryId: EntityId;
  /** ISO local date: YYYY-MM-DD */
  date: string;
  /** Indexed month key for fast monthly queries: YYYY-MM */
  monthKey: string;
}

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
}

export interface UpdateExpenseInput {
  amountCents?: number;
  description?: string;
  categoryId?: EntityId;
  date?: string;
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  categories: Category[];
  expenses: Expense[];
}
