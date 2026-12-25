import { customAlphabet } from 'nanoid';

/**
 * Generates IDs compatible with both IndexedDB and Appwrite Document IDs
 * (alphanumeric lowercase, 20 chars — Appwrite allows up to 36 chars).
 */
const generateAlphaNum = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 20);

export function createEntityId(): string {
  return generateAlphaNum();
}
