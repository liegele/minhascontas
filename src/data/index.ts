import type { StorageProvider } from '@/domain/repositories';
import { IndexedDBStorageProvider } from './indexeddb/IndexedDBStorageProvider';

export { db } from './indexeddb/db';
export { CATEGORY_COLORS, DEFAULT_CATEGORIES, SUGGESTED_CATEGORIES } from './indexeddb/seed';

/**
 * Active storage provider.
 * Future migration to Appwrite only requires swapping or wrapping this provider.
 */
export const storage: StorageProvider = new IndexedDBStorageProvider();
